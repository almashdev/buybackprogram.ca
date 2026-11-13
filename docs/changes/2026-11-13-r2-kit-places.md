# 0020_kit_places: the shared Ontario place set

| Migration | What it adds | Source | Guide chapters |
|---|---|---|---|
| `0020_kit_places` | The 444 Ontario municipalities of the province's list (kit 0.1.3 `sql/places.sql.tmpl`) in `app.place`, with tier, parent, area and the official name; population, latitude and longitude columns (null until filled from a named source); `app.place_has_facts`, the kit's `hasFacts` rule, added to the quality gate of `app.seo_page` and `app.seo_sitemap`; upper-tier places (counties, regions, districts) have no pages | kit `sql/places.sql.tmpl`, `@almash/kit/places` README | None (search plumbing) |

What changed for pages:

- `/sell/<model>/<place>` and `/business/<place>` now answer for every lower and single-tier municipality (384 places), not only the 60 seeded in 0011. An unknown place is refused by the kit place set before any database read.
- A place page is indexable only when the carrier days are confirmed AND the place has its 2021 population and coordinates. Both are missing today, so every place page stays `noindex` and out of the sitemap. Nothing was invented.
- The page names the area the province lists ("Barrie is in Simcoe, Ontario").
- `norfolk-county` (0011) is now `norfolk`, the kit's slug. It was never indexed, so no redirect is needed.

Not ported, with the reason: the kit template's `create table` (BuyBack already had `app.place`; the migration adds the kit's columns and constraints to it instead) and its grant to `service_role` (BuyBack's web role reads places only through `app.seo_page`).
