select test.suite('46 Search Console sync');
select test.mk_staff('gadmin', 'admin'); select test.mk_staff('gsales', 'sales');
create temp table g0 as select app.gsc_sync_begin('[{"path":"/sell"}]') as r;
select test.eq('not connected: no sync is due', (select r ->> 'due' from g0), 'false');
select test.throws('only an administrator connects', format($$select app.gsc_connect('tok', 'a@example.test', %L)$$, test.id('staff:gsales')), 'administrators');
select test.ok('without a vault the token cannot be stored, and the link stays as it was', to_regnamespace('vault') is not null or (select status from app.gsc_link) = 'not_connected');
update app.gsc_link set status = 'connected', account_email = 'a@example.test';
create temp table g1 as select app.gsc_sync_begin('[{"path":"/sell"},{"path":"/bad path"}]') as r;
select test.ok('connected: a sync is due, with only the clean paths to inspect', (select (r ->> 'due')::boolean and (r -> 'pages')::text = '["/sell"]' from g1));
select test.eq('a second try inside the hour is not due', app.gsc_sync_begin() ->> 'due', 'false');
create temp table fin as select app.gsc_sync_finish(jsonb_build_object('ok', true, 'property', 'sc-domain:example.test', 'window_start', '2026-11-01', 'window_end', '2026-11-28',
  'totals', jsonb_build_object('clicks', 5, 'impressions', 200, 'ctr', 0.025, 'position', 11.2),
  'pages', jsonb_build_array(jsonb_build_object('path', '/sell', 'clicks', 5, 'impressions', 200, 'ctr', 0.025, 'position', 11.2),
    jsonb_build_object('path', '/offer/iphone-13/in/canada-ontario-barrie', 'clicks', 0, 'impressions', 5, 'ctr', 0, 'position', 20),
    jsonb_build_object('path', '/offer/iphone-13/in/canada', 'clicks', 0, 'impressions', 4, 'ctr', 0, 'position', 3)),
  'rows', jsonb_build_array(jsonb_build_object('path', '/sell', 'query', 'sell iphone toronto', 'clicks', 5, 'impressions', 120, 'position', 9)),
  'candidates', jsonb_build_array(jsonb_build_object('path', '/sell', 'reason', 'position', 'impressions', 200, 'queries', jsonb_build_array(jsonb_build_object('query', 'Sell iPhone Toronto', 'impressions', 120)))),
  'inspected', jsonb_build_array(jsonb_build_object('path', '/sell', 'state', 'Submitted and indexed', 'bucket', 'indexed')))) as r;
select test.eq('the finish stores pages, queries, inspections and the queue', (select (r - 'ok')::text from fin), '{"rows": 1, "pages": 3, "queued": 1, "inspected": 1}');
select test.eq('pages people found are remembered: a click, or 5 showings at place 20 or better (0133)', app.seo_earned_paths(), array['/sell', '/offer/iphone-13/in/canada-ontario-barrie']);
select test.eq('totals are on the link', (select impressions from app.gsc_link), 200::bigint);
select test.eq('no second sync the same day', app.gsc_sync_begin() ->> 'due', 'false');
select test.eq('the queued search is cleaned', (select queries -> 0 ->> 'query' from app.gsc_rewrite_queue), 'sell iphone toronto');
select test.eq('the Admin reads the view through the door', (app.door(test.id('staff:gadmin'), 'aal2', 'admin_read', 'gsc_view') -> 'link' ->> 'clicks'), '5');
select test.throws('sales cannot read the Admin view', format($$select app.door(%L, 'aal2', 'admin_read', 'gsc_view')$$, test.id('staff:gsales')));
select test.throws('sales cannot disconnect', format($$select app.door(%L, 'aal2', 'admin_do', 'gsc_disconnect')$$, test.id('staff:gsales')));
select app.gsc_sync_finish('{"ok":false,"error":"token revoked","reconnect":true}');
select test.eq('a revoked token marks the link', (select status from app.gsc_link), 'error');
select test.eq('the Admin gets an alert', (select count(*) from app.alert where code = 'gsc_reconnect' and staff_id = test.id('staff:gadmin')), 1::bigint);
select test.eq('sales gets none', (select count(*) from app.alert where code = 'gsc_reconnect' and staff_id = test.id('staff:gsales')), 0::bigint);
select app.door(test.id('staff:gadmin'), 'aal2', 'admin_do', 'gsc_disconnect');
select test.eq('disconnect clears the link', (select status from app.gsc_link), 'not_connected');
