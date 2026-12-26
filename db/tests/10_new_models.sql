-- 0105: the newer models are in the table with their sizes and no price, "ask us" until priced, and quick to price.
select test.suite('new models');
select test.eq('a new model is on the site with no price and its sizes', (select jsonb_build_object('s', m -> 'storages', 'z', m -> 'sizes', 't', m -> 'top_cents') from jsonb_array_elements(app.catalogue() -> 'types' -> 0 -> 'models') m where m ->> 'slug' = 'iphone-18-pro'),
  '{"s": [], "z": ["256GB", "512GB", "1TB", "2TB"], "t": null}'::jsonb);
select test.eq('it asks us, never a made-up number', app.quote_make('{"model":"iphone-18-pro","storage":"256GB","condition":"good"}') ->> 'ask_us', 'true');
select test.eq('and its page is offered to search all the same (0135)', app.seo_page('worth', 'iphone-18-pro', null) ->> 'index', 'true');
select test.ok('and in the sitemap', exists (select 1 from jsonb_array_elements(app.seo_sitemap()) x where x ->> 'path' like '%iphone-18%'));
select test.eq('the short address finds it', app.seo_page('worth', '18-pro', null) ->> 'to', '/worth/iphone-18-pro');
select test.eq('a priced model carries its best price', (select (m ->> 'top_cents')::integer from jsonb_array_elements(app.catalogue() -> 'types' -> 0 -> 'models') m where m ->> 'slug' = 'iphone-16-pro-max'),
  (select max(price_cents) from app.device_price dp join app.device_model m on m.id = dp.model_id where m.slug = 'iphone-16-pro-max' and dp.active));
select test.ok('the market job searches for the new iPhones', exists (select 1 from jsonb_array_elements(app.market_models()) m where m ->> 'slug' = 'iphone-18-pro'));
select test.ok('and there are no more than it searches in a day', jsonb_array_length(app.market_models()) <= 40);
create temp table nm as select app.door(test.id('staff:sales'), 'aal2', 'staff_read', 'prices_list', '{"type":"iphone"}') d;
select test.ok('the price screen lists it as still to price', exists (select 1 from nm, jsonb_array_elements(d -> 'missing') m where m ->> 'slug' = 'iphone-18-pro' and jsonb_array_length(m -> 'left') = 4 and (m ->> 'priced')::int = 0));
select test.ok('a fully priced model is not listed', not exists (select 1 from nm, jsonb_array_elements(d -> 'missing') m where m ->> 'slug' = 'iphone-16'));
select test.eq('Sales prices several boxes in one save', app.door(test.id('staff:sales'), 'aal2', 'staff_do', 'prices_model_set', '{"model":"iphone-18-pro","c_256gb_like_new":100000,"c_256gb_good":90000,"c_512gb_good":""}') ->> 'rows', '2');
select test.eq('the estimator quotes it at once', app.quote_make('{"model":"iphone-18-pro","storage":"256GB","condition":"good"}') ->> 'unit_price_cents', '90000');
select test.eq('what is left to price shrinks', (select m -> 'left' -> 0 -> 'conditions' from jsonb_array_elements(app.models_to_price('iphone')) m where m ->> 'slug' = 'iphone-18-pro'), '["fair", "broken"]'::jsonb);
select test.throws('one bad price saves none', format($$select app.door(%L, 'aal2', 'staff_do', 'prices_model_set', '{"model":"iphone-18-pro","c_1tb_good":90000,"c_1tb_fair":-5}')$$, test.id('staff:sales')), 'whole number of dollars');
select test.throws('an empty form is refused', format($$select app.door(%L, 'aal2', 'staff_do', 'prices_model_set', '{"model":"iphone-18-pro"}')$$, test.id('staff:sales')), 'at least one price');
select test.throws('Intake cannot price', format($$select app.door(%L, 'aal2', 'staff_do', 'prices_model_set', '{"model":"iphone-18-pro","c_1tb_good":90000}')$$, test.id('staff:intake')), 'Sales and administrators');
select app.door(test.id('staff:admin'), 'aal2', 'admin_do', 'model_save', '{"type":"other-android","name":"Test Phone 1","storages":"128gb, 1tb"}');
select test.eq('an Admin gives a new model its sizes', (select storages from app.device_model where slug = 'test-phone-1'), '{128GB,1TB}'::text[]);
select test.throws('sizes must read like sizes', format($$select app.door(%L, 'aal2', 'admin_do', 'model_save', '{"type":"other-android","name":"Test Phone 2","storages":"big"}')$$, test.id('staff:admin')), '128GB, 256GB');
delete from app.device_price where model_id = (select id from app.device_model where slug = 'iphone-18-pro');
delete from app.quote where model_id = (select id from app.device_model where slug = 'iphone-18-pro');
delete from app.device_model where slug = 'test-phone-1';
