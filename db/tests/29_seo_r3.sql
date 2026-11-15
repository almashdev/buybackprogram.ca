-- Release 3 search pages: the comparison pages and the guides follow the gate and the sitemap; site search finds
-- models by name and the guides; the comparison page says nothing of anyone else's prices.
select test.suite('seo r3');
update app.device_price set set_on = current_date, active = true where true;
select test.ok('a comparison page exists for a priced model and may be indexed', (select j ->> 'status' = 'ok' and (j ->> 'index')::boolean and (j ->> 'top_cents')::integer > 0 from (select app.seo_compare_page('trade-in', 'iphone-13') j) x));
select test.eq('an unknown way or model is not found', (app.seo_compare_page('pawn-shop', 'iphone-13') ->> 'status') || '/' || (app.seo_compare_page('trade-in', 'toaster-9') ->> 'status'), 'not_found/not_found');
select test.ok('the sitemap lists both comparisons for a priced model', (select count(*) = 2 from jsonb_array_elements(app.seo_sitemap()) u where u ->> 'path' in ('/compare/sell-vs-trade-in/iphone-13', '/compare/sell-vs-private-sale/iphone-13')));
update app.device_price set set_on = current_date - 60 where model_id = (select id from app.device_model where slug = 'iphone-13');
select test.ok('a model with no current price drops out of the comparisons and the sitemap', not (app.seo_compare_page('trade-in', 'iphone-13') ->> 'index')::boolean
  and not exists (select 1 from jsonb_array_elements(app.seo_sitemap()) u where u ->> 'path' like '/compare/%/iphone-13'));
update app.device_price set set_on = current_date where model_id = (select id from app.device_model where slug = 'iphone-13');
select test.eq('six guides are published with a title and a summary inside the search limits', (select count(*) from jsonb_array_elements(app.howto_public(null)) g where length(g ->> 'title') between 20 and 60 and length(g ->> 'summary') between 70 and 160), 6::bigint);
select test.ok('a guide links to models we buy and to the other guides', (select jsonb_array_length(j -> 'others') = 5 and jsonb_array_length(j -> 'models') >= 3 from (select app.howto_public('find-imei-number') j) x));
select test.ok('the guides are in the sitemap', (select count(*) = 7 from jsonb_array_elements(app.seo_sitemap()) u where u ->> 'path' like '/guides%'));
select test.ok('site search finds a model by name and a guide by its words', (select bool_or(r ->> 'path' = '/worth/iphone-13') from jsonb_array_elements(app.site_search('iphone 13')) r)
  and (select bool_or(r ->> 'path' like '/guides/%') from jsonb_array_elements(app.site_search('activation lock')) r));
select test.throws('a guide keeps its length rules', $$select app.howto_save('{"slug":"find-imei-number","title":"Short","summary":"x","body_md":"y"}')$$, 'Check the lengths');
