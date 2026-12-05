# 0071: Search Console sync (almash REQ-068)

BuyBack had the Search Console tables and the token vault (0006) and sent IndexNow, but nothing read Search Console. Migration 0071 adds the daily read, as CarmaCars and AdRunners have it.

- Database: `app.gsc_sync_begin` (one sync a day, one attempt an hour; the pages inspected are this site's fixed and gated sitemap paths), `app.gsc_sync_finish` (page and query figures, URL inspection, pages worth writing again, an alert to the Admins when Google refuses), `app.gsc_connect` (Admin only, token to the vault), `app.gsc_view` and `app.gsc_disconnect` (door routes `admin_read:gsc_view`, `admin_do:gsc_disconnect`). Two settings: `gsc_sync_on`, `gsc_inspect_max`. The three functions the site calls are on the pinned list in `db/tests/02_security.sql`.
- Site: `src/integrations/search`, the `gsc` tick job (every 30 minutes; the database allows one sync a day), `/admin/seo` shows the figures, with `connect` and `callback` routes.
- Owner step: the Google client id and secret already used for sign-in are enough; add `https://buybackprogram.ca/admin/seo/callback` to the OAuth client's redirect addresses and turn on the Search Console API, then press Connect on `/admin/seo`. The vault exists on the Almash server only.
- Tests: `db/tests/46_gsc_sync.sql`. The vault part is not testable on the local stack: the test checks the link stays unchanged without a vault.
