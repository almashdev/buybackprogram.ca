-- The price table and the quote (release 1 acceptance 1).
select test.suite('prices');
select test.eq('the seed keeps the old estimator base: iPhone 13, 128GB, like new', (select price_cents from app.device_price dp join app.device_model m on m.id = dp.model_id where m.slug = 'iphone-13' and storage = '128GB' and condition = 'like-new'), 36000);
select test.eq('good is 85 percent, rounded to $5', (select price_cents from app.device_price dp join app.device_model m on m.id = dp.model_id where m.slug = 'iphone-13' and storage = '128GB' and condition = 'good'), 30500);
select test.eq('the estimator returns the price-table price', (app.quote_make('{"model":"iphone-13","storage":"128GB","condition":"good"}') ->> 'unit_price_cents')::integer, 30500);
select test.eq('a carrier-locked device is priced by the setting, rounded to $5', (app.quote_make('{"model":"iphone-13","storage":"128GB","condition":"good","carrier_locked":true}') ->> 'unit_price_cents')::integer, 27500);
-- a shown quote is frozen; the next quote gets the new price
create temp table q1 as select (app.quote_make('{"model":"iphone-14","storage":"256GB","condition":"fair"}') ->> 'quote_id')::uuid id;
select app.door(test.id('staff:sales'), 'aal2', 'staff_do', 'price_set', '{"model":"iphone-14","storage":"256GB","condition":"fair","price_cents":99900}');
select test.eq('changing the price changes the next quote', (app.quote_make('{"model":"iphone-14","storage":"256GB","condition":"fair"}') ->> 'unit_price_cents')::integer, 99900);
select test.ok('and not an already-shown quote', (select (app.quote_get(id) ->> 'unit_price_cents')::integer <> 99900 from q1));
select test.eq('the price change is in the history', (select count(*) from app.device_price_history h join app.device_price dp on dp.id = h.price_id join app.device_model m on m.id = dp.model_id where m.slug = 'iphone-14' and dp.storage = '256GB' and dp.condition = 'fair'), 2::bigint);
select test.eq('a model with no active price shows ask us', app.quote_make('{"model":"other","storage":"128GB","condition":"good"}') ->> 'ask_us', 'true');
select test.eq('an unknown model shows ask us, never a made-up number', app.quote_make('{"model":"nokia-3310","storage":"128GB","condition":"good"}') - 'reason', '{"ask_us": true}'::jsonb);
update app.device_price dp set set_on = current_date - 30 from app.device_model m where m.id = dp.model_id and m.slug = 'iphone-12';
select test.eq('a price past the review window shows ask us', app.quote_make('{"model":"iphone-12","storage":"128GB","condition":"good"}') ->> 'ask_us', 'true');
select test.ok('and its model offers no storage in the estimator', (select jsonb_array_length(m -> 'storages') = 0 from jsonb_array_elements(app.catalogue() -> 'types' -> 0 -> 'models') m where m ->> 'slug' = 'iphone-12'));
select app.door(test.id('staff:sales'), 'aal2', 'staff_do', 'prices_reviewed', '{"type":"iphone"}');
select test.ok('"these prices are current" brings it back', app.quote_make('{"model":"iphone-12","storage":"128GB","condition":"good"}') ->> 'ask_us' = 'false');
select test.throws('a price must be whole dollars above zero', format($$select app.door(%L, 'aal2', 'staff_do', 'price_set', '{"model":"iphone-13","storage":"128GB","condition":"good","price_cents":1050}')$$, test.id('staff:sales')), 'whole number of dollars');
select test.throws('an import with a bad row imports nothing', format($$select app.door(%L, 'aal2', 'staff_do', 'prices_import', '{"rows":[{"model":"iphone-13","storage":"128GB","condition":"good","price":"310"},{"model":"no-such","storage":"128GB","condition":"good","price":"10"}]}')$$, test.id('staff:sales')), 'Nothing was imported');
select test.eq('so the good row is unchanged', (select price_cents from app.device_price dp join app.device_model m on m.id = dp.model_id where m.slug = 'iphone-13' and storage = '128GB' and condition = 'good'), 30500);
select app.door(test.id('staff:sales'), 'aal2', 'staff_do', 'prices_import', '{"rows":[{"model":"iphone-13","storage":"128GB","condition":"good","price":"310"}]}');
select test.ok('a clean import sets the prices', (select price_cents from app.device_price dp join app.device_model m on m.id = dp.model_id where m.slug = 'iphone-13' and storage = '128GB' and condition = 'good') = 31000);
select test.throws('Intake cannot set a price', format($$select app.door(%L, 'aal2', 'staff_do', 'price_set', '{"model":"iphone-13","storage":"128GB","condition":"good","price_cents":100}')$$, test.id('staff:intake')), 'Sales and administrators');
select app.door(test.id('staff:admin'), 'aal2', 'admin_do', 'model_save', '{"type":"samsung-galaxy","name":"Samsung Galaxy S25","brand":"Samsung"}');
select app.door(test.id('staff:sales'), 'aal2', 'staff_do', 'price_set', '{"model":"samsung-galaxy-s25","storage":"256GB","condition":"good","price_cents":60000}');
select test.ok('a new model by data entry needs no code change', (app.quote_make('{"model":"samsung-galaxy-s25","storage":"256GB","condition":"good"}') ->> 'unit_price_cents') = '60000');
