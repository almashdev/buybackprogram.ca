-- Email: suppression, unsubscribe, dedupe. Search pages: the quality gate.
select test.suite('email');
select app.email_suppress('Bounce@Example.test', 'bounce');
select test.ok('a hard bounce suppresses the address', exists (select 1 from app.email_suppression where address = 'bounce@example.test'));
select app.notify('contact_received', 'bounce@example.test', '{}', 'bounce-1');
select test.eq('and later email to it is not queued', (select status from app.notification_outbox where dedupe_key = 'bounce-1'), 'suppressed');
select app.unsubscribe_email('bea@example.test');
select test.ok('one-click unsubscribe withdraws BuyBack marketing consent', not app.may_market_email('bea@example.test'));
select app.notify('contact_received', 'bea@example.test', '{}', 'bea-1');
select test.eq('and transactional email still goes', (select status from app.notification_outbox where dedupe_key = 'bea-1'), 'queued');
select app.notify('contact_received', 'd@example.test', '{}', 'dk'); select app.notify('contact_received', 'd@example.test', '{}', 'dk');
select test.eq('the same dedupe key sends once', (select count(*) from app.notification_outbox where to_address = 'd@example.test'), 1::bigint);
select test.ok('the outbox hands the sender what is waiting', jsonb_array_length(app.outbox_unrendered(50)) > 0);
select app.outbox_rendered(jsonb_build_object('id', id, 'subject', 's', 'html', 'h', 'text', 't', 'from', 'f', 'reply_to', 'r')) from app.notification_outbox where dedupe_key = 'dk';
select test.ok('then what is rendered and due', exists (select 1 from jsonb_array_elements(app.outbox_due(100) -> 'rows') r where r ->> 'subject' = 's'));
select app.outbox_result(jsonb_build_array(jsonb_build_object('id', id, 'status', 'sent', 'provider', 'ses', 'message_id', 'm1'))) from app.notification_outbox where dedupe_key = 'dk';
select test.ok('a sent row leaves the queue', (select status = 'sent' and sent_at is not null from app.notification_outbox where dedupe_key = 'dk'));
create temp table alerts_before as select count(*) n from app.notification_outbox where code = 'staff_site_alert';
update app.notification_outbox set send_after = now() - interval '20 minutes' where status = 'queued';
select test.ok('the stale-outbox check turns red', (select not (c ->> 'ok')::boolean from jsonb_array_elements(app.site_checks_run()) c where c ->> 'code' = 'outbox_stale'));
select test.ok('and tells every admin by email', (select count(*) from app.notification_outbox where code = 'staff_site_alert') > (select n from alerts_before));
select test.ok('once, not on every run', (select app.site_checks_run() is not null) and (select count(*) from app.alert where code = 'staff_site_alert' and title like '%outbox%') = (select count(*) from app.staff where active and role = 'admin'));

select test.suite('seo');
select test.eq('a worth page with current prices is indexable', app.seo_page('worth', 'iphone-15', null) ->> 'index', 'true');
select test.ok('with at least 8 page facts', (app.seo_page('worth', 'iphone-15', null) ->> 'facts')::integer >= 8);
select test.eq('a place page without a local signal is noindex', app.seo_page('sell', 'iphone-15', 'toronto') ->> 'index', 'false');
select test.eq('and still answers for people', app.seo_page('sell', 'iphone-15', 'toronto') ->> 'status', 'ok');
select test.eq('place pages are not in the sitemap yet', (select count(*) from jsonb_array_elements(app.seo_sitemap()) x where x ->> 'path' like '/sell/%'), 0::bigint);
select app.door(test.id('staff:admin'), 'aal2', 'admin_do', 'carrier_days_set', '{"province":"ON","days_min":1,"days_max":3,"confirmed":true}');
select test.eq('confirmed carrier days alone are not enough: the place needs its facts', app.seo_page('sell', 'iphone-15', 'toronto') ->> 'index', 'false');
update app.place set population = null, lat = null, lng = null where slug = 'toronto';   -- migration 0070 loaded the census facts; take them away for the gate test
select test.ok('the reason names the missing place facts', app.seo_page('sell', 'iphone-15', 'toronto') -> 'reasons' ? 'no place facts yet (population and coordinates from a named source)');
select test.ok('the kit place set is loaded: 444 places, upper tier without pages', (select count(*) from app.place) = 444 and not exists (select 1 from app.place where tier = 'upper' and active));
-- the facts are back (test values here; migration 0070 holds the real ones from the 2021 census)
update app.place set population = 1, lat = 43.65, lng = -79.38 where slug = 'toronto';
select test.eq('confirmed carrier days and place facts alone are not a local signal: the page would only swap a name', app.seo_page('sell', 'iphone-15', 'toronto') ->> 'index', 'false');
select test.ok('the reason names the sellers paid from the place', app.seo_page('sell', 'iphone-15', 'toronto') -> 'reasons' ? 'too few sellers paid from this place in 12 months');
select test.ok('and the place stays out of the sitemap', not exists (select 1 from jsonb_array_elements(app.seo_sitemap()) x where x ->> 'path' = '/sell/iphone-15/toronto'));
-- test values only: three sellers from Toronto paid this year (removed again below)
with s as (insert into app.seller (email, address) select 'seo-seller-' || i || '@example.test', '{"city":"Toronto","province":"ON"}' from generate_series(1, 3) i returning id)
insert into app.sale (code, title, offer_cents, status, seller_id, paid_at) select app.sale_code(), 'SEO test device', 10000, 'paid_out', id, now() - interval '1 month' from s;
select test.eq('three sellers paid from the place make the local signal', app.seo_page('sell', 'iphone-15', 'toronto') ->> 'index', 'true');
select test.eq('and the page shows that count', (app.seo_page('sell', 'iphone-15', 'toronto') #>> '{place,sellers_paid}')::integer, 3);
select test.ok('then the top models appear by place in the sitemap', (select count(*) from jsonb_array_elements(app.seo_sitemap()) x where x ->> 'path' = '/sell/iphone-15/toronto') = 1);
delete from app.sale where title = 'SEO test device'; delete from app.seller where email like 'seo-seller-%@example.test';
update app.device_price dp set active = false from app.device_model m where m.id = dp.model_id and m.slug = 'iphone-15';
select test.eq('pausing the offer makes the page noindex', app.seo_page('worth', 'iphone-15', null) ->> 'index', 'false');
select test.eq('and drops it from the sitemap', (select count(*) from jsonb_array_elements(app.seo_sitemap()) x where x ->> 'path' like '%/iphone-15' or x ->> 'path' like '%/iphone-15/%'), 0::bigint);
select test.ok('and no related list links to it', not exists (select 1 from jsonb_array_elements(app.seo_page('worth', 'iphone-15-plus', null) -> 'related') r where r ->> 'slug' = 'iphone-15'));
select test.ok('a price change queues the page for IndexNow', exists (select 1 from app.indexnow_queue where path = '/worth/iphone-15' and sent_at is null));
select test.ok('only gated pages are handed to IndexNow', not exists (select 1 from jsonb_array_elements_text(app.indexnow_take(1000) -> 'paths') p where p = '/worth/iphone-15'));
select test.eq('a synonym answers a redirect to the model page', app.seo_page('sell', '13-pro-max', 'toronto') ->> 'to', '/sell/iphone-13-pro-max/toronto');
select test.eq('an unknown place is not found', app.seo_page('sell', 'iphone-13', 'atlantis') ->> 'status', 'not_found');
select test.eq('a single storage and condition page is noindex', app.seo_page('worth', 'iphone-13', null, '128GB', 'good') ->> 'index', 'false');
update app.carrier_days set region_on = false where province = 'ON';
select test.eq('a switched-off region is not found', app.seo_page('sell', 'iphone-13', 'toronto') ->> 'status', 'not_found');
update app.carrier_days set region_on = true where province = 'ON';  -- back on: the smoke run uses this database
select test.throws('a redirect cannot point at itself', format($$select app.door(%L, 'aal2', 'admin_do', 'redirect_save', '{"from":"/a","to":"/a"}')$$, test.id('staff:admin')), 'cannot point at itself');
