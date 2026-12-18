-- iPhone market prices (migration 0081, REQ-106): samples roll up to a median, factors give the offer and listing price,
-- the job writes offers only where no Admin set the row, and nothing reaches the browser roles.
select test.suite('market prices');
create temp table mp_add as
  select g, app.market_sample_add(jsonb_build_object('model', 'iphone-16', 'storage', '128gb', 'condition', 'good', 'source', 'manual_marketplace',
    'price_cents', (array[60000, 62000, 64000, 66000, 68000, 20000, 150000])[g], 'ref', 'mp-' || g)) as r
  from generate_series(1, 7) g;
select test.eq('seven samples are added', (select count(*) from app.market_sample where ref like 'mp-%'), 7::bigint);
select test.eq('the same ref is not added twice', app.market_sample_add(jsonb_build_object('model', 'iphone-16', 'storage', '128GB', 'condition', 'good', 'source', 'manual_marketplace', 'price_cents', 64000, 'ref', 'mp-3')) ->> 'added', 'false');
select test.throws('an unknown model is refused', $$select app.market_sample_add('{"model":"nope","storage":"128GB","condition":"good","price_cents":50000}')$$, 'not in the price table');
select test.throws('a silly price is refused', $$select app.market_sample_add('{"model":"iphone-16","storage":"128GB","condition":"good","price_cents":5}')$$, 'between');
select app.market_refresh();
select test.eq('the two outliers are dropped, five samples count', (select sample_n from app.market_price mp join app.device_model m on m.id = mp.model_id where m.slug = 'iphone-16' and mp.storage = '128GB' and mp.condition = 'good'), 5);
select test.eq('the median is the middle price', (select median_cents from app.market_price mp join app.device_model m on m.id = mp.model_id where m.slug = 'iphone-16' and mp.storage = '128GB' and mp.condition = 'good'), 64000);
select test.eq('the offer is 60 percent of the median to the nearest five dollars', app.market_offer_cents(64000), 38500);
select test.eq('the listing is 90 percent of the median to the nearest five dollars', app.market_listing_cents(64000), 57500);
update app.setting set value = '0.5' where key = 'market_offer_factor';
select test.eq('the factor is an Admin setting', app.market_offer_cents(64000), 32000);
update app.setting set value = '0.60' where key = 'market_offer_factor';
select test.eq('nothing is written to the price table while market_apply is off', app.market_apply(), 0);
update app.setting set value = 'true' where key = 'market_apply';
select test.eq('with market_apply on, the enough-sample row is written', app.market_apply(), 1);
select test.eq('the written offer is the factor times the median', (select price_cents from app.device_price dp join app.device_model m on m.id = dp.model_id where m.slug = 'iphone-16' and dp.storage = '128GB' and dp.condition = 'good'), 38500);
select app.price_set('{"model":"iphone-16","storage":"128GB","condition":"good","price_cents":40000}');
select test.eq('an Admin price pins the row', (select market_pinned from app.device_price dp join app.device_model m on m.id = dp.model_id where m.slug = 'iphone-16' and dp.storage = '128GB' and dp.condition = 'good'), true);
select app.market_apply();
select test.eq('the job leaves a pinned row alone', (select price_cents from app.device_price dp join app.device_model m on m.id = dp.model_id where m.slug = 'iphone-16' and dp.storage = '128GB' and dp.condition = 'good'), 40000);
select test.eq('the list shows both prices', (app.market_prices('{"model":"iphone-16"}') -> 0 ->> 'listing_cents')::int, 57500);
select test.eq('browser roles cannot read the samples', has_table_privilege('anon', 'app.market_sample', 'select') or has_table_privilege('authenticated', 'app.market_sample', 'select') or has_table_privilege('anon', 'app.market_price', 'select') or has_table_privilege('authenticated', 'app.market_price', 'select'), false);
select test.eq('the web role may run the tick, list models and add samples, nothing else', has_function_privilege('service_role', 'app.market_tick()', 'execute') and has_function_privilege('service_role', 'app.market_sample_add(jsonb)', 'execute') and not has_function_privilege('service_role', 'app.market_apply()', 'execute'), true);
