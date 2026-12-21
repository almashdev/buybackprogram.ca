select test.suite('99 content freshness');
insert into app.note_post (slug, title, description, body_md, topic_id, persona_id, status, source, published_at, updated_at)
  values ('old-note', 'An old note with a long title', 'An old note description that is long enough to pass the length check and short enough for search.', repeat('Old body. ', 120), 't1', 'p1', 'published', 'seed', now() - interval '300 days', now() - interval '250 days');
update app.note_post set updated_at = now() where slug = 'old-note';
select test.ok('a date edited by hand does not move the date', (select updated_at < now() - interval '249 days' from app.note_post where slug = 'old-note'));
update app.gsc_link set status = 'connected', last_sync_day = null, last_attempt_at = null;
select test.eq('the sync is told the content date of each note', (app.gsc_sync_begin('[]'::jsonb) -> 'content_dates' ->> '/notes/old-note') is not null, true);
update app.note_post set body_md = repeat('New body from today. ', 60) where slug = 'old-note';
select test.ok('changed content moves the date', (select updated_at > now() - interval '1 minute' from app.note_post where slug = 'old-note'));
select app.gsc_sync_finish(jsonb_build_object('ok', true, 'window_start', '2026-11-01', 'window_end', '2026-11-28', 'totals', '{}'::jsonb,
  'candidates', jsonb_build_array(jsonb_build_object('path', '/notes/old-note', 'reason', 'stale', 'clicks', 9, 'impressions', 30))));
select test.eq('a stale page is queued with its reason', (select reason from app.gsc_rewrite_queue where path = '/notes/old-note'), 'stale');
delete from app.note_post where slug = 'old-note';
