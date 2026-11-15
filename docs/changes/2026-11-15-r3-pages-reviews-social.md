# Device type and industry pages, outside reviews, social posts, page openings (migrations 0043, 0044)

Migration `0043_pages_reviews_social.sql`, guides in `0044_learn_content.sql`, DB test `33_pages_reviews_social.sql`. From CarmaCars 2002, 2210, 2220, 1860, 2402 and SEO_PAGES.md BB4 and BB5.

| Part | What changed |
| --- | --- |
| BB4 | `/sell-<type>/<place>` for the six device types (`seo_type_page`): the type's models with today's top prices, mail-in days, payout terms; indexed only with the place's local signal, like every place page. Linked from each sell-in-a-place page |
| BB5 | `/business/sell-<type>/<industry>` and `/<place>` (`seo_industry_page`, `app.industry`: 12 industries with their own opening, typical devices and two answered questions, shown as FAQ data). A pair that makes no sense is a 404. Only each industry's main device type is in the sitemap, so pages that differ only by price list stay out of search. Linked from `/business` |
| Page cache | `/sell-<type>/` joins the programmatic prefixes in `server/page-store.mjs` and `src/proxy.ts` |
| Outside reviews | Daily `outside_reviews` job (`src/integrations/google/reviews.ts`, fake until the profile keys are set) publishes profile reviews as written, updates edited ones, matches a paid seller by first name, initial and a payout in the 30 days before, alerts Sales (urgent for 1 or 2 stars). Admin adds a review from elsewhere with its link on Reviews |
| Social posts | `app.social_post`, scheduled on Growth, published by the `social` job every 5 minutes to the Facebook page and Instagram (`pagePost`, fake without the page keys), within `social_posts_per_day` |
| Page openings | `app.seo_draft`: Admin queues openings for model pages; the `seo_drafts` job writes them from our own figures (the model inside the allowance as feature `seo`, or from the figures alone); nothing shows until Admin approves on Search; then `/worth/<model>` shows it and IndexNow is told |
| Docs | `docs/seo/writing-kit.md`, `docs/seo/batches.md` |

Defaults (your default, confirm): the 12 industries and their device types; three social posts a day; a review matches on first name, last initial and a payout within 30 days.
