# 0092: content freshness (almash REQ-110, BuyBack REQ-1229)

- Note dates: trigger `note_post_content_touch` (kit `app.content_touch`) on `app.note_post`, the /notes blog. `updated_at` moves only when title, description or body changes; a hand-edited date, or `app.note_save` with the same text, leaves it as it was.
- Stale winners: a note with 3 or more Search Console clicks in 28 days and no content change for 180 days joins `app.gsc_rewrite_queue` with reason `stale`. `app.gsc_sync_begin` returns `content_dates` (path `/notes/<slug>`); `app.gsc_sync_finish` and the table check accept the reason; Admin > Search says why in words (`rewriteReasonText`).
- Other pages (model and area pages, events, shop) are generated or have no written body in a table, so only the notes carry the trigger.
- Kit 0.44.2. Test: db/tests/99_content_freshness.sql. Schema marker 0092.
