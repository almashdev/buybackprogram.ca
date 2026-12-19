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

-- Admin and Sales price screen (migration 0085, REQ-106): the list carries the table price and the pinned flag, and a pin action
-- that Sales and Admin may run but Intake may not.
select test.suite('market admin');
select test.eq('the list shows the table price of a row that exists', (app.market_prices('{"model":"iphone-16"}') -> 0 ->> 'price_cents')::int, 40000);
select test.eq('the list shows a pinned row as pinned', (app.market_prices('{"model":"iphone-16"}') -> 0 ->> 'pinned')::boolean, true);
select app.market_pin_set('{"model":"iphone-16","storage":"128gb","condition":"good","pinned":false}');
select test.eq('unpin clears the flag and keeps the price', (select (not market_pinned and price_cents = 40000) from app.device_price dp join app.device_model m on m.id = dp.model_id where m.slug = 'iphone-16' and dp.storage = '128GB' and dp.condition = 'good'), true);
select test.eq('the list shows it unpinned', (app.market_prices('{"model":"iphone-16"}') -> 0 ->> 'pinned')::boolean, false);
select app.market_apply();
select test.eq('an unpinned row follows the market again', (select price_cents from app.device_price dp join app.device_model m on m.id = dp.model_id where m.slug = 'iphone-16' and dp.storage = '128GB' and dp.condition = 'good'), 38500);
select app.market_pin_set('{"model":"iphone-16","storage":"128GB","condition":"good","pinned":true}');
select test.eq('pin sets the flag', (select market_pinned from app.device_price dp join app.device_model m on m.id = dp.model_id where m.slug = 'iphone-16' and dp.storage = '128GB' and dp.condition = 'good'), true);
select test.throws('a row with no table price cannot be pinned', $$select app.market_pin_set('{"model":"iphone-16","storage":"4TB","condition":"good","pinned":true}')$$, 'Set its price first');
insert into app.staff (id, email, name, role) values (test.id('staff:mk_sales'), 'mk-sales@example.test', 'Mia Sales', 'sales'), (test.id('staff:mk_intake'), 'mk-intake@example.test', 'Ian Intake', 'intake') on conflict (id) do nothing;
select test.eq('Sales may unpin through the door', app.door(test.id('staff:mk_sales'), 'aal2', 'staff_do', 'price_market_pin', '{"model":"iphone-16","storage":"128GB","condition":"good","pinned":false}') ->> 'pinned', 'false');
select test.eq('Sales may read the market list through the door', jsonb_array_length(app.door(test.id('staff:mk_sales'), 'aal2', 'staff_read', 'price_market', '{}')) >= 1, true);
select test.throws('Intake may not pin', format($$select app.door(%L, 'aal2', 'staff_do', 'price_market_pin', '{"model":"iphone-16","storage":"128GB","condition":"good","pinned":true}')$$, test.id('staff:mk_intake')), 'Sales and administrators');
select test.throws('Intake may not add a sample', format($$select app.door(%L, 'aal2', 'staff_do', 'price_market_sample', '{}')$$, test.id('staff:mk_intake')), 'Sales and administrators');
select test.eq('the web role cannot run the pin function directly', has_function_privilege('service_role', 'app.market_pin_set(jsonb)', 'execute'), false);

-- A person's sample is always a Marketplace sample, and one person has a daily cap (setting) and a per-minute limit.
select app.door(test.id('staff:mk_sales'), 'aal2', 'staff_do', 'price_market_sample', '{"model":"iphone-16","storage":"128GB","condition":"good","price_cents":61000,"source":"ebay","ref":"mk-src-1"}');
select test.eq('a client source is ignored', (select source from app.market_sample where ref = 'mk-src-1'), 'manual_marketplace');
do $$
declare i integer; v_msg text;
begin
  for i in 1..4 loop
    perform app.door(test.id('staff:mk_sales'), 'aal2', 'staff_do', 'price_market_sample', jsonb_build_object('model', 'iphone-16', 'storage', '128GB', 'condition', 'good', 'price_cents', 61000 + i));
  end loop;
  begin
    perform app.door(test.id('staff:mk_sales'), 'aal2', 'staff_do', 'price_market_sample', '{"model":"iphone-16","storage":"128GB","condition":"good","price_cents":62000}');
    raise exception 'the sixth sample in a minute was not refused';
  exception when sqlstate 'P0001' then get stacked diagnostics v_msg = message_text; if v_msg not like 'Too many%' then raise; end if; end;
end $$;
delete from app.rate_limit_hits where key like 'market_sample_min:%';
update app.setting set value = '5' where key = 'market_sample_daily_cap';
select test.throws('past the daily cap is refused', format($$select app.door(%L, 'aal2', 'staff_do', 'price_market_sample', '{"model":"iphone-16","storage":"128GB","condition":"good","price_cents":63000}')$$, test.id('staff:mk_sales')), 'daily limit');
select test.eq('the web role cannot run the staff sample function directly', has_function_privilege('service_role', 'app.market_sample_staff(jsonb, uuid)', 'execute'), false);
