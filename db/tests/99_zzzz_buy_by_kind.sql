-- 0159: buy by kind (REQ-053). The lowest price of the kind that works is picked, a part is no device, an empty kind is told once.
\echo 'buy by kind'
create temp table had as select id, status from app.resale_item where status in ('listed', 'reserved');
update app.resale_item set status = 'draft' where id in (select id from had);
insert into app.resale_item (number, model_id, title, condition, price_cents, status, listed_at) values
  ('S9001', (select id from app.device_model where type_id = 'iphone' order by sort limit 1), 'Kind phone one', 'good', 30000, 'listed', now()),
  ('S9002', null, 'iPhone 12, added by hand', 'fair', 20000, 'listed', now()), ('S9003', null, 'iPhone 11 cracked', 'broken', 5000, 'listed', now()),
  ('S9004', null, 'iPhone 12 mini', 'good', 10000, 'reserved', now()), ('S9005', null, 'iPhone case', 'good', 1500, 'listed', now()), ('S9006', null, 'Galaxy Tab A9', 'good', 9000, 'listed', now()), ('S9007', null, 'Samsung Galaxy S22', 'good', 25000, 'listed', now());
select test.eq('the lowest price that works and is free', app.shop_pick('iphone') ->> 'number', 'S9002');
select test.ok('the tiles say the price of the pick', app.shop_kinds() @> '[{"code": "iphone", "open": true, "from_cents": 20000, "href": "/shop/pick/iphone"}, {"code": "samsung", "from_cents": 25000}, {"code": "ipad", "open": false, "from_cents": null}]');
select test.ok('a case and a tablet are no phone; no such kind is nothing', app.resale_kind(null, 'iPhone case') is null and app.resale_kind(null, 'Galaxy Tab A9') is null and app.shop_pick('fridge') is null);
select test.ok('titles: the device by its name, never a part', (select bool_and(app.resale_kind(null, t) is not distinct from k) from (values ('iPhone 13 with box and charger', 'iphone'), ('iPhone 12, no charger', 'iphone'), ('iPhone 12 - new battery', 'iphone'), ('iPhone13', 'iphone'), ('Samsung A54', 'samsung'), ('Galaxy Z Flip 5', 'samsung'), ('iPad with keyboard', 'ipad'), ('MacBook Air with charger', 'macbook'),
  ('Moto G Power', 'android'), ('Pixel 7a', 'pixel'), ('AirPods for iPhone', null), ('iPhone screen', null), ('iPhone 11 logic board', null), ('iPhone 13 dock', null), ('Pixel Buds Pro', null), ('Pixel Watch', null), ('OnePlus Buds', null), ('Moto 360 watch', null), ('Xiaomi scooter', null), ('Galaxy Watch 5', null), ('Galaxy Buds', null), ('iPad keyboard', null)) v(t, k)));
select test.eq('the page of a device knows its kind', app.shop_item('S9001') ->> 'kind_label', 'iPhone');
create function pg_temp.ask(p_n text, p_pick text) returns text language plpgsql as $$ declare v uuid; begin v := (app.lead_capture(jsonb_build_object('kind', 'buy', 'item', p_n, 'pick', p_pick, 'name', 'Kim', 'email', 'kind-' || p_n || coalesce(p_pick, '') || '@example.test')) ->> 'id')::uuid; return (select device ->> 'model_name' from app.lead where id = v); end $$;
select test.eq('a request from a pick says that another one is fine', pg_temp.ask('S9002', 'iphone'), 'iPhone 12, added by hand (S9002), or any iPhone at that price');
select test.eq('another kind than the device is dropped', pg_temp.ask('S9002', 'ipad'), 'iPhone 12, added by hand (S9002)');
select test.eq('without a pick nothing changes', pg_temp.ask('S9001', null), 'Kind phone one (S9001)');
update app.todo set done_at = now(), created_at = now() - interval '40 days' where source = 'shop_kind';
select test.eq('one To do for the empty kinds', app.shop_kind_watch(), 1);
select test.ok('it names them and goes to Sales', (select title like '%Google Pixel, Android phone, iPad, MacBook.%' and role = 'sales' from app.todo where source = 'shop_kind' and done_at is null));
insert into app.resale_item (number, title, condition, price_cents, status, listed_at) values ('S9008', 'iPad 9', 'good', 20000, 'listed', now());
select test.eq('not twice', app.shop_kind_watch(), 0);
select test.ok('its words follow the shop', (select title not like '%iPad%' from app.todo where source = 'shop_kind' and done_at is null));
insert into app.resale_item (number, title, condition, price_cents, status, listed_at) values ('S9009', 'Google Pixel 7', 'good', 20000, 'listed', now()), ('S9010', 'OnePlus 9', 'good', 20000, 'listed', now()), ('S9011', 'MacBook Air', 'good', 20000, 'listed', now());
select app.shop_kind_watch();
select test.ok('closed when nothing is empty', not exists (select from app.todo where source = 'shop_kind' and done_at is null));
delete from app.resale_item where number = 'S9011';
select test.eq('a kind that is empty again after that is told at once', app.shop_kind_watch(), 1);
update app.todo set done_at = now(), created_at = now() - interval '40 days' where source = 'shop_kind' and done_at is null;
select test.eq('closed by hand, it stays closed for 30 days', app.shop_kind_watch(), 0);
select test.throws('visitors never call it themselves', $$set local role anon; select app.shop_pick('iphone')$$, 'permission denied');
reset role;
delete from app.lead where email like 'kind-s90%@example.test'; delete from app.resale_item where number like 'S90%'; delete from app.todo where source = 'shop_kind';
update app.resale_item i set status = h.status from had h where h.id = i.id;
\echo 'buy by kind: done'
