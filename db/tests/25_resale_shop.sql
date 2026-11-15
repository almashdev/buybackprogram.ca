-- The resale shop: who may list, a bought device goes on sale only once its seller is paid and it is wiped with a clear
-- IMEI check, listing needs a photo, the public reads show only listed or reserved devices, and a buyer's request is a
-- 'buy' lead priced from the shop row.
select test.suite('resale shop');
select test.mk_staff('shop_admin', 'admin'); select test.mk_staff('shop_sales', 'sales'); select test.mk_staff('shop_intake', 'intake'); select test.mk_staff('shop_fin', 'finance');
create function pg_temp.d(p_who text, p_call text, p_name text, p jsonb default '{}') returns jsonb language sql as $$ select app.door(test.id('staff:' || p_who), 'aal2', p_call, p_name, p) $$;
insert into app.sale (id, code, title, offer_cents, status) values (test.id('shop-sale-paid'), 'BB-SHOP01', 'iPhone 13', 30000, 'paid_out'), (test.id('shop-sale-open'), 'BB-SHOP02', 'iPhone 12', 20000, 'received');
insert into app.sale_device (id, sale_id, n, model_name, storage, quoted_condition, unit_cents, graded_condition, wiped, imei_check) values
  (test.id('dev-ready'), test.id('shop-sale-paid'), 1, 'iPhone 13', '128GB', 'good', 30000, 'like-new', true, 'clear'),
  (test.id('dev-unwiped'), test.id('shop-sale-paid'), 2, 'iPhone 13', '128GB', 'good', 30000, 'good', false, 'clear'),
  (test.id('dev-unpaid'), test.id('shop-sale-open'), 1, 'iPhone 12', '64GB', 'fair', 20000, 'fair', true, 'clear');

select test.throws('Finance cannot add a shop device', $$select pg_temp.d('shop_fin', 'staff_do', 'resale_save', '{"title":"Pixel 7","condition":"good","price_cents":30000}')$$, 'Sales, Intake and administrators');
select test.throws('a device whose seller is not paid cannot go on sale', format($$select pg_temp.d('shop_intake', 'staff_do', 'resale_save', '{"device_id":"%s","price_cents":40000}')$$, test.id('dev-unpaid')), 'seller is paid');
select test.throws('an unwiped device cannot go on sale', format($$select pg_temp.d('shop_intake', 'staff_do', 'resale_save', '{"device_id":"%s","price_cents":40000}')$$, test.id('dev-unwiped')), 'Wipe the device');
select test.ok('the ready list shows the paid, wiped and clear device, not the unwiped or unpaid one', (select bool_or(x ->> 'id' = test.id('dev-ready')::text) and not bool_or(x ->> 'id' in (test.id('dev-unwiped')::text, test.id('dev-unpaid')::text))
  from jsonb_array_elements(pg_temp.d('shop_sales', 'staff_read', 'resale_list') -> 'ready') x));
create temp table it as select pg_temp.d('shop_intake', 'staff_do', 'resale_save', format('{"device_id":"%s","price_cents":45000,"colour":"Blue"}', test.id('dev-ready'))::jsonb) r;
select test.ok('a bought device takes its model, storage and graded condition', (select title = 'iPhone 13' and storage = '128GB' and condition = 'like-new' and status = 'draft' from app.resale_item where id = (select (r ->> 'id')::uuid from it)));
select test.throws('the same device cannot be listed twice', format($$select pg_temp.d('shop_intake', 'staff_do', 'resale_save', '{"device_id":"%s","price_cents":45000}')$$, test.id('dev-ready')), 'already in the shop');
select test.throws('a price is needed', $$select pg_temp.d('shop_sales', 'staff_do', 'resale_save', '{"title":"Pixel 7","condition":"good"}')$$, null);
select test.throws('listing needs a photo', format($$select pg_temp.d('shop_sales', 'staff_do', 'resale_status', '{"id":"%s","to":"listed"}')$$, (select r ->> 'id' from it)), 'at least one photo');
select test.ok('a draft is not in the shop', jsonb_array_length(app.shop_list()) = 0 and app.shop_item((select r ->> 'number' from it)) is null);
create function pg_temp.photo(n integer) returns jsonb language sql as $$
  select jsonb_build_object('item_id', (select r ->> 'id' from it), 'key', 'resale/2026/11/00000000-0000-4000-8000-' || lpad(n::text, 12, '0') || '.jpg', 'content_type', 'image/jpeg', 'bytes', 2048) $$;
select test.throws('a key the server did not build is refused', $$select pg_temp.d('shop_sales', 'staff_do', 'resale_photo_add', pg_temp.photo(1) || '{"key":"../etc/passwd"}')$$, null);
select test.throws('an SVG is refused', $$select pg_temp.d('shop_sales', 'staff_do', 'resale_photo_add', pg_temp.photo(1) || '{"content_type":"image/svg+xml"}')$$, null);
create temp table ph1 as select pg_temp.d('shop_sales', 'staff_do', 'resale_photo_add', pg_temp.photo(1)) r;
select pg_temp.d('shop_sales', 'staff_do', 'resale_status', jsonb_build_object('id', (select r ->> 'id' from it), 'to', 'listed'));
select test.ok('a listed device is in the shop with its photo', (select (x ->> 'number') = (select r ->> 'number' from it) and jsonb_array_length(x -> 'photos') = 1 and x ->> 'price_cents' = '45000' and x ->> 'condition_label' = 'Like new'
  from jsonb_array_elements(app.shop_list()) x));
select test.ok('the public read carries no staff data', not (app.shop_item((select r ->> 'number' from it)) ?| array['id', 'created_by', 'sale_device_id', 'from_sale']));
select test.ok('a photo of a listed device is public', (app.shop_photo((select (r ->> 'id')::uuid from ph1)) ->> 'public')::boolean);
select test.throws('the last photo of a listed device stays', format($$select pg_temp.d('shop_sales', 'staff_do', 'resale_photo_remove', '{"id":"%s"}')$$, (select r ->> 'id' from ph1)), 'keeps at least one photo');
update app.setting set value = '1' where key = 'shop_photos_max';
select test.throws('the photo count is capped by a setting', $$select pg_temp.d('shop_sales', 'staff_do', 'resale_photo_add', pg_temp.photo(2))$$, 'most photos');
update app.setting set value = '8' where key = 'shop_photos_max';

-- a buyer asks to buy: a 'buy' lead, the device and price from the shop row (not the form)
create temp table bl as select app.lead_capture(jsonb_build_object('kind', 'buy', 'name', 'Bo Buyer', 'email', 'bo@example.test', 'item', (select r ->> 'number' from it), 'device', '{"model_name":"Free phone"}'::jsonb, 'dedupe_key', 'buy-1')) r;
select test.ok('a buy request is a lead priced from the shop', (select kind = 'buy' and value_cents = 45000 and device ->> 'model_name' like 'iPhone 13 (S%' and device ->> 'item' = (select r ->> 'number' from it) from app.lead where id = (select (r ->> 'id')::uuid from bl)));
select test.ok('Sales are alerted with the device named', exists (select 1 from app.activity where summary like 'Wants to buy from the shop: iPhone 13%'));
select test.throws('a device not in the shop cannot be asked for', $$select app.lead_capture('{"kind":"buy","name":"Bo","email":"bo2@example.test","item":"S1"}')$$, 'no longer in the shop');

select pg_temp.d('shop_sales', 'staff_do', 'resale_status', jsonb_build_object('id', (select r ->> 'id' from it), 'to', 'sold'));
select test.ok('a sold device leaves the shop and its photos are private', jsonb_array_length(app.shop_list()) = 0 and app.shop_photo((select (r ->> 'id')::uuid from ph1)) is null);
select test.ok('staff still open the photo of a sold device', app.shop_photo((select (r ->> 'id')::uuid from ph1), test.id('staff:shop_sales')) is not null);
select test.throws('a sold device is final', format($$select pg_temp.d('shop_sales', 'staff_do', 'resale_status', '{"id":"%s","to":"listed"}')$$, (select r ->> 'id' from it)), 'is sold');
select test.ok('every shop change was audited', (select count(*) >= 4 from app.audit_log where subject like 'resale%'));
