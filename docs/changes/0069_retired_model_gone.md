# 0069 Retired model pages answer 410, crawlers never get the Busy 503, sitemaps never shrink on a failed read

Ported from CarmaCars r50 hotfix 2 (REQ-667, REQ-612, REQ-680: 992a8d46, c07fb854; REQ-148, REQ-167: 460da11c, 256286a7, 21dd81f3).

- **410 Gone**: the page of a device model we no longer buy (`app.device_model.active` false) answers 410 instead of rendering: `/worth/<slug>`, `/sell/<slug>[/<place>]`, `/fr/valeur/<slug>`. `app.seo_gone_models()` lists the slugs (not a synonym of a live model); `src/proxy.ts` reads it through `src/server/gone.ts` (cached five minutes, last good copy kept; a failed read lets the page render as before). Search engines drop a 410 sooner than a 404.
- **Crawlers**: `server/entry.mjs` checks a crawler that names itself Googlebot, Google-InspectionTool or bingbot by reverse DNS and a forward lookup of its CF-Connecting-IP (`crawlerVerifier`, `server/page-store.mjs`). A verified crawler gets the kept copy up to 7 days old, or a render in its own lane (`CRAWLER_RENDERS`, 2 by default), outside the crawler pace: never the Busy 503. Other crawlers keep the pace and the cap.
- **Sitemap**: `/sitemap.xml` reads the gated pages, the shop and the events without a silent fallback: a failed read with no last good copy answers 503 with Retry-After, and the log line names the file and the read (`named`, `src/lib/sitemap-guard.ts`), instead of a 200 with pages missing.
- Already true here, now tested: the sitemap lists only model pages `app.seo_page` serves as indexable (`db/tests/45_sitemap_live_gone.sql`); landing pages cannot be empty (check constraints on `app.industry.intro` and `app.howto.body_md`).
- Not ported: CarmaCars' stored sitemap rows (its sitemaps list millions of addresses; BuyBack's one file is read live, cached with a last good copy).

Guides: no change (no screen changed).

Tests: `db/tests/45_sitemap_live_gone.sql`, `server/page-store.test.mjs` (REQ-667), `src/lib/sitemap-guard.test.ts` (REQ-148).
