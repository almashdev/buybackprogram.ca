# Marketing and media rows (migration 0049)

Migration `0049_growth_media.sql`, DB test `36_growth_ops.sql`, smoke section 18. From CarmaCars 0970/1880, 0990/2100/2200/2400/2690, 2210/2220, 1053, 0167, 0216, 0760 and the events page, adapted.

| Part | What changed |
| --- | --- |
| Call me now (Site Call button) | `Call me now` beside **Call me back later** under a quote (`/api/call-now`, `app.site_call_start`): a call-now lead and an urgent alert to every salesperson; pressing **Call** on the lead takes it (`site_call_take`) and the hub places the call on the shared line; untaken after `site_call_ring_seconds` (90) it becomes a call-back To do (`site_calls_tick`, every minute). No business name in the greeting |
| Photo touch-ups (AI image editing) | `app.photo_edit` from original intake or seller photos only; Gemini adapter (`src/integrations/media`), result in storage under `edits/`; Intake approves before use; the original is kept; served only to Intake and Admin (`/staff/photo-edit/<id>`) |
| Short social videos (3 rows) | `app.social_video`: script from the price table (hook, top and lowest price, steps, ask), length, caption and cover; render adapter; **Schedule** takes the next free slot from `video_slots` (11:30, 19:00) and becomes a social post with `video_url`; posted on the Facebook page's videos |
| Events | `app.marketing_event`, `/events` and `/events/<slug>` with Event JSON-LD; published events in the sitemap until they end; IndexNow on publish |
| Marketing photo scenes (2 rows) | `app.marketing_scene` (4 seeded), `app.marketing_photo`; one photo per model and scene; Admin approves; approved photos public at `/media/<id>` |
| Drive photo import | `app.drive_import`: only the folder id is kept from the link; the Drive API lists images, each becomes a library photo; the bytes are checked like any upload |
| Advertising automation | `app.ad_campaign`, `app.ad_day`; links carry `utm_campaign=<code>`, so leads per campaign are counted; daily `ads_tick` pauses above `ads_max_cents_per_lead` ($25) over 7 days, stops all at `ads_daily_cap_cents` ($30), drafts a campaign when a model's top price rises `ads_price_rise_pct` (10%) in a week; adapters with fakes |
| Listing channels and directory sign-ups | `app.directory` (12 Canadian directories seeded) with status and our listing link, the standard answers (name, phone 647-575-3377 from settings, website, category, area, description); `app.listing_channel` price feeds at `/api/feeds/<token>` (JSON or CSV, rate limited) |

Admin: **Marketing** (`/admin/marketing`). Intake: touch-ups on the sale page. Sales: Call me now alerts on the lead.

Defaults (your default, confirm): every switch on; ring 90 seconds; video slots 11:30 and 19:00; ads cap $30 a day, pause above $25 a lead, draft at a 10% price rise; nothing is spent, rendered or generated until the keys are set (owner step 34).
