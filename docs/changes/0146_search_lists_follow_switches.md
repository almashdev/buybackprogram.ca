# 0146: the search lists follow the switches again

REQ-112 and REQ-134 of the platform, from the independent review of 0136.

- A device type an Admin switched off: its models leave `/sitemap.xml` and the grid files, and their pages say noindex until it is on again.
- The town pages (`/sell/<model>/<town>`) have their own switch, so they stay offered when only the price pages are off. New key `sell_models` in `app.seo_lists()`.
- `/trade-in` and `/cash-for` with another name of a model or a place we no longer list: one permanent redirect, not two.
- A page title never cuts the name of its place (kit 0.98.1).

Test: db/tests/12_email_seo.sql, src/lib/seo/grid.test.ts.
