# 0136 Every page is offered to search (REQ-112, almash REQ-134)

Owner, Dec 26: "offering every single page", the same rules on every Almash site.

- Every page that answers says index, names itself and stands in one sitemap file, the strongest first: the places, the prices by storage and condition, the uses, the device types, the industries, then each model in each place. Before, a page waited for a price, three sellers paid in the place and confirmed carrier days.
- A model with no price today says "ask us". A place we do not buy from yet says "coming soon". The buyers' pages do the same with none in stock.
- `/trade-in/...` and `/cash-for/...` answer one permanent redirect to `/offer/...`, which says "Also searched as". A town the source lists twice is one page.
- Each page has a title of its own, 20 to 60 characters. Places with the same name are told apart.
- `app.seo_lists()` (new) gives the short lists; a file is worked out from its number. Two are made at once, then 503 with Retry-After.
- The settings `place_quality_gate`, `seo_min_facts` and `seo_place_min_sellers` are gone. The family switches stay.
- One place with a very long name answered 404: fixed.
- What Admin and Sales read about search in their guides is corrected.
- Backward compatible: the site before this one reads the same functions. Undo: put it back.

Test: `src/lib/seo/grid.test.ts`, `src/lib/seo/buy.test.ts`, `db/tests/12_email_seo.sql`, `db/tests/33_pages_reviews_social.sql`, `scripts/smoke.mjs` (random pages of every kind of sitemap file).
