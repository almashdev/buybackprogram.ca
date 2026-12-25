-- 0103: several devices in one quote. Prices come from the table whatever the browser sends; "ask us" adds nothing to the total; the
-- threshold decides between an online sale and the business desk; one lead and one sale hold every device at its own price.
select test.suite('quote list');
create temp table keep96 as select key, value from app.setting where key in ('device_test_required', 'bulk_threshold', 'id_check_required');
update app.setting set value = 'false' where key = 'device_test_required';
update app.device_price set set_on = current_date, active = true where true;
create function pg_temp.door(p_who text, p_call text, p_name text, p jsonb default '{}') returns jsonb language sql as $$ select app.door(test.id('staff:' || p_who), 'aal2', p_call, p_name, p) $$;
create function pg_temp.price(p_model text, p_cond text) returns integer language sql as $$ select dp.price_cents from app.device_price dp join app.device_model m on m.id = dp.model_id where m.slug = p_model and dp.storage = '128GB' and dp.condition = p_cond $$;
create function pg_temp.ref(p_list jsonb) returns jsonb language sql as $$ select jsonb_agg(case when x ->> 'quote_id' is null then x else jsonb_build_object('quote_id', x -> 'quote_id') end) from jsonb_array_elements(p_list -> 'lines') x $$;
-- a model the table knows but has no price for
insert into app.device_model (type_id, slug, name) values ('iphone', 'list-test-phone', 'List Test Phone');

create temp table q1 as select app.quote_list(jsonb_build_object('items', jsonb_build_array(
  '{"model":"iphone-15","storage":"128GB","condition":"like-new","quantity":2,"unit_price_cents":9999900}'::jsonb,
  '{"model":"iphone-13","storage":"128GB","condition":"good","carrier_locked":true}'::jsonb))) d;
select test.eq('a price sent by the browser is ignored: the table price stands', (select (d #>> '{lines,0,unit_price_cents}')::integer from q1), pg_temp.price('iphone-15', 'like-new'));
select test.eq('a carrier-locked line gets the locked price of a single quote', (select (d #>> '{lines,1,unit_price_cents}')::integer from q1),
  (app.quote_make('{"model":"iphone-13","storage":"128GB","condition":"good","carrier_locked":true}') ->> 'unit_price_cents')::integer);
select test.eq('the total is each price times its count', (select (d ->> 'total_cents')::integer from q1), (select 2 * (d #>> '{lines,0,unit_price_cents}')::integer + (d #>> '{lines,1,unit_price_cents}')::integer from q1));
select test.eq('three devices are an online sale', (select d ->> 'route' from q1), 'online');
create temp table q2 as select app.quote_list(jsonb_build_object('items', pg_temp.ref(d) || '[{"model":"list-test-phone","storage":"128GB","condition":"good","unit_price_cents":50000}]'::jsonb)) d from q1;
select test.ok('a device with no price is "ask us" and adds nothing to the total', (select (d #>> '{lines,2,ask_us}')::boolean and d #>> '{lines,2,unit_price_cents}' is null and (d ->> 'ask_us_devices')::integer = 1 from q2) and (select q2.d ->> 'total_cents' = q1.d ->> 'total_cents' from q1, q2));
select test.ok('reading the list again keeps the frozen quotes', (select q2.d #>> '{lines,0,quote_id}' = q1.d #>> '{lines,0,quote_id}' from q1, q2));
select test.eq('the same quote twice counts once', (select (app.quote_list(jsonb_build_object('items', pg_temp.ref(d) || pg_temp.ref(d))) ->> 'devices')::integer from q1), 3);
select test.throws('an empty list is refused', $$select app.quote_list('{"items":[]}')$$, 'Add a device');
select test.throws('a model that is not known is refused', $$select app.quote_list('{"items":[{"model":"no-such-thing","storage":"128GB","condition":"good"}]}')$$, 'Choose the model');

-- one lead for the list, and the prices are the frozen ones even when the browser changes them
create temp table l1 as select (app.lead_capture(jsonb_build_object('kind', 'sell', 'name', 'Lee List', 'email', 'list1@example.test', 'dedupe_key', 'list1', 'device', '{"route":"mail"}'::jsonb,
  'items', (select jsonb_agg(x || '{"unit_price_cents": 1, "quantity": 50}') from jsonb_array_elements(pg_temp.ref((select d from q1))) x))) ->> 'id')::uuid id;
select test.eq('one lead', (select count(*) from app.lead where email = 'list1@example.test'), 1::bigint);
select test.ok('its lines hold the frozen prices and counts', (select count(*) = 2 and sum(quantity) = 3 and sum(unit_price_cents * quantity) = (select (d ->> 'total_cents')::integer from q1) from app.lead_item where lead_id = (select id from l1)));
select test.eq('the lead value is the total', (select value_cents from app.lead where id = (select id from l1)), (select (d ->> 'total_cents')::integer from q1));
select test.ok('the confirmation email lists each device and the total', (select (vars ->> 'has_list')::boolean and jsonb_array_length(vars -> 'device_rows') = 2 and vars #>> '{device_rows,0,label}' = 'iPhone 15, 128GB, Like new x 2' and vars ->> 'device_name' = '3 devices: iPhone 15 and iPhone 13'
  and vars ->> 'list_total' = app.money((select (d ->> 'total_cents')::integer from q1)) from app.notification_outbox where code = 'sell_request_received' and to_address = 'list1@example.test'));
select test.ok('staff read the same list on the lead', (select (d #>> '{list,devices}')::integer = 3 and jsonb_array_length(d #> '{list,lines}') = 2 from (select pg_temp.door('sales', 'staff_read', 'lead_get', jsonb_build_object('id', (select id from l1))) d) x));
create temp table t1 as select token from app.lead where id = (select id from l1);
select test.ok('the request page shows the list and offers accept now', (select (d ->> 'can_accept_now')::boolean and (d #>> '{list,total_cents}') = (select d ->> 'total_cents' from q1) from (select app.my_request((select token from t1)) d) x));

-- one sale with every device, then the bill of sale, intake one by one, and the payout amount
select app.accept_now((select token from t1)); select app.accept_now((select token from t1));
create temp table s1 as select * from app.sale where lead_id = (select id from l1);
select test.eq('accept now makes one sale', (select count(*) from s1), 1::bigint);
select test.ok('the sale has three devices, each at its own price, and the total', (select s.quantity = 3 and s.kind = 'online' and s.offer_cents = (select (d ->> 'total_cents')::integer from q1) and (select array_agg(n order by n) = array[1, 2, 3] and sum(unit_cents) = s.offer_cents and count(distinct unit_cents) = 2 and count(*) filter (where carrier_locked) = 1 from app.sale_device where sale_id = s.id) from s1 s));
select app.seller_act((select token from s1), null, null, 'accept', jsonb_build_object('name', 'Lee Q List', 'address', '{"line1":"1 Example St","city":"Toronto","province":"ON","postal":"M5V 1A1"}'::jsonb, 'payout_method', 'etransfer', 'payout_detail', 'list1@example.test', 'declares', '{"owner":true,"not_stolen":true,"signed_out":true,"truthful":true}'::jsonb));
select test.ok('the bill of sale names each device with its price', (select body like '%iPhone 15 128GB (Like new, ' || app.money(pg_temp.price('iphone-15', 'like-new')) || ')%iPhone 13 128GB (Good, %' from app.agreement where sale_id = (select id from s1)));
select pg_temp.door('intake', 'staff_do', 'intake_receive', jsonb_build_object('code', (select code from s1)));
create temp table dv as select id, n, row_number() over (order by n) r from app.sale_device where sale_id = (select id from s1);
select pg_temp.door('intake', 'staff_do', 'intake_grade', jsonb_build_object('device_id', (select id from dv where r = 1), 'condition', 'like-new', 'imei', '356938035643809', 'lock_state', 'none', 'wipe_method', 'factory_reset'));
select test.throws('the inspection cannot finish with devices not graded', format($$select pg_temp.door('admin', 'staff_do', 'intake_finish', '{"id":"%s"}')$$, (select id from s1)), '2 of the devices');
select pg_temp.door('intake', 'staff_do', 'intake_grade', jsonb_build_object('device_id', (select id from dv where r = 2), 'condition', 'fair', 'serial', 'LISTTEST02', 'lock_state', 'none', 'wipe_method', 'factory_reset', 'note', 'Deep scratches'));
select pg_temp.door('intake', 'staff_do', 'intake_grade', jsonb_build_object('device_id', (select id from dv where r = 3), 'condition', 'good', 'serial', 'LISTTEST03', 'lock_state', 'none', 'wipe_method', 'factory_reset'));
select test.ok('only the device that differs changes price', (select array_agg(final_unit_cents = unit_cents order by n) = array[true, false, true] from app.sale_device where sale_id = (select id from s1)));
select app.document_add(jsonb_build_object('kind', 'intake_photo', 'sale_id', (select id from s1), 'key', 'intake/2026/12/list.jpg', 'content_type', 'image/jpeg', 'bytes', 1000, 'sha256', 'x', 'staff_id', test.id('staff:intake')));
select pg_temp.door('admin', 'staff_do', 'intake_finish', jsonb_build_object('id', (select id from s1), 'reason', 'Deep scratches on one phone', 'evidence_override', 'Photos kept on the bench camera for this test'));
select test.ok('the final offer is the sum of the three final prices', (select s.status = 'final_offer_sent' and s.final_cents = (select sum(final_unit_cents) from app.sale_device where sale_id = s.id) from app.sale s where id = (select id from s1)));
select test.ok('the final offer email lists every device with its final price', (select jsonb_array_length(vars -> 'device_rows') = 3 from app.notification_outbox where code = 'final_offer_ready' and to_address = 'list1@example.test'));
select app.seller_act((select token from s1), null, null, 'final_accept', '{"name":"Lee Q List","declares":{"seen":true}}');
select test.eq('one payout, for the final total', (select array_agg(amount_cents) from app.payout where sale_id = (select id from s1) and kind = 'payout'), (select array[final_cents] from app.sale where id = (select id from s1)));

-- "ask us" in a list: no accept now; staff price that line, or leave it out
create temp table l2 as select (app.lead_capture(jsonb_build_object('kind', 'sell', 'name', 'Ash Ask', 'email', 'list2@example.test', 'dedupe_key', 'list2', 'items', pg_temp.ref(d))) ->> 'id')::uuid id from q2;
select test.ok('a list with an unpriced device waits for a person', (select not (app.my_request(token) ->> 'can_accept_now')::boolean from app.lead where id = (select id from l2)));
select test.throws('and cannot be accepted by hand of the browser', format($$select app.accept_now('%s')$$, (select token from app.lead where id = (select id from l2))), 'no longer be accepted online');
select test.throws('staff must price the unpriced line', format($$select pg_temp.door('sales', 'staff_do', 'offer_create', '{"lead_id":"%s"}')$$, (select id from l2)), 'has no current price');
select test.throws('Sales cannot invent a price for it', format($$select pg_temp.door('sales', 'staff_do', 'offer_create', '{"lead_id":"%s","price_3":20000}')$$, (select id from l2)), 'Ask an Admin');
select pg_temp.door('admin', 'staff_do', 'offer_create', jsonb_build_object('lead_id', (select id from l2), 'price_3', 20000));
select test.ok('an Admin prices it: one sale, four devices', (select quantity = 4 and offer_cents = (select (d ->> 'total_cents')::integer + 20000 from q1) and status = 'requested' from app.sale where lead_id = (select id from l2)));
select pg_temp.door('admin', 'staff_do', 'offer_send', jsonb_build_object('id', (select id from app.sale where lead_id = (select id from l2))));
select test.ok('the offer email lists each device', (select jsonb_array_length(vars -> 'device_rows') = 3 and (vars ->> 'has_list')::boolean from app.notification_outbox where code = 'offer_ready' and to_address = 'list2@example.test'));
create temp table l3 as select (app.lead_capture(jsonb_build_object('kind', 'sell', 'email', 'list3@example.test', 'dedupe_key', 'list3', 'items', pg_temp.ref(d))) ->> 'id')::uuid id from q2;
select pg_temp.door('sales', 'staff_do', 'offer_create', jsonb_build_object('lead_id', (select id from l3), 'skip_3', true));
select test.ok('a line can be left out, and the lead says so', (select quantity = 3 from app.sale where lead_id = (select id from l3)) and exists (select 1 from app.lead_note where lead_id = (select id from l3) and body like 'Left out of the offer: List Test Phone%'));

-- a price past its last day: priced again on reading, refused on sending
create temp table q3 as select app.quote_list('{"items":[{"model":"iphone-15","storage":"128GB","condition":"good","quantity":3},{"model":"iphone-13","storage":"128GB","condition":"good"}]}') d;
update app.quote set valid_until = now() - interval '1 minute' where id = (select (d #>> '{lines,0,quote_id}')::uuid from q3);
select test.throws('sending an expired price is refused', format($$select app.lead_capture(jsonb_build_object('kind', 'sell', 'email', 'list4@example.test', 'items', '%s'::jsonb))$$, (select pg_temp.ref(d) from q3)), 'passed its last day');
create temp table q4 as select app.quote_list(jsonb_build_object('items', pg_temp.ref(d))) d from q3;
select test.ok('reading it gives the price of today in a new frozen quote with the same count', (select (q4.d #>> '{lines,0,repriced}')::boolean and q4.d #>> '{lines,0,quote_id}' <> q3.d #>> '{lines,0,quote_id}' and (q4.d #>> '{lines,0,quantity}')::integer = 3 and not (q4.d #>> '{lines,1,repriced}')::boolean from q3, q4));

-- the threshold
create temp table q5 as select app.quote_list('{"items":[{"model":"iphone-15","storage":"128GB","condition":"good","quantity":7},{"model":"list-test-phone","storage":"1TB","condition":"good","carrier_locked":true,"quantity":3}]}') d;
select test.eq('ten devices go to the business desk, unpriced ones count too', (select d ->> 'route' from q5), 'business');
select test.throws('an online request for ten is refused', format($$select app.lead_capture(jsonb_build_object('kind', 'sell', 'email', 'list5@example.test', 'items', '%s'::jsonb))$$, (select pg_temp.ref(d) from q5)), 'business team');
select test.throws('the business form needs the company', format($$select app.lead_capture(jsonb_build_object('kind', 'bulk', 'email', 'list5@example.test', 'items', '%s'::jsonb))$$, (select pg_temp.ref(d) from q5)), 'Company name');
create temp table l5 as select (app.lead_capture(jsonb_build_object('kind', 'bulk', 'name', 'Bo Bulk', 'company', 'Example Ten Ltd', 'email', 'list5@example.test', 'dedupe_key', 'list5', 'items', pg_temp.ref(d))) ->> 'id')::uuid id from q5;
select test.ok('the business lead has the count and the list', (select kind = 'bulk' and device ->> 'device_count' = '10' from app.lead where id = (select id from l5)) and (select count(*) = 2 from app.lead_item where lead_id = (select id from l5)));
select pg_temp.door('sales', 'staff_do', 'bulk_deal_create', jsonb_build_object('lead_id', (select id from l5)));
select test.ok('the bulk deal opens with the list filled in: the frozen price kept, the unpriced line flagged, 1TB and the lock kept', (select count(*) = 2 and count(*) filter (where n = 1 and unit_cents = (select (d #>> '{lines,0,unit_price_cents}')::integer from q5) and problem is null) = 1
  and count(*) filter (where n = 2 and storage = '1TB' and carrier_locked and problem like 'No current price%') = 1 from app.bulk_line where sale_id = (select id from app.sale where lead_id = (select id from l5))));
select pg_temp.door('admin', 'staff_do', 'bulk_line_set', jsonb_build_object('id', (select id from app.bulk_line where n = 2 and sale_id = (select id from app.sale where lead_id = (select id from l5))), 'unit_cents', 10000));
select pg_temp.door('admin', 'staff_do', 'bulk_offer_send', jsonb_build_object('id', (select id from app.sale where lead_id = (select id from l5))));
select test.ok('the bulk offer holds all ten devices and their locks', (select count(*) = 10 and count(*) filter (where carrier_locked) = 3 from app.sale_device where sale_id = (select id from app.sale where lead_id = (select id from l5))));
update app.setting set value = '3' where key = 'bulk_threshold';
select test.eq('the threshold is a setting', (select app.quote_list(jsonb_build_object('items', pg_temp.ref(d))) ->> 'route' from q1), 'business');
update app.setting set value = '10' where key = 'bulk_threshold';
create temp table l6 as select (app.lead_capture(jsonb_build_object('kind', 'bulk', 'company', 'Small Ltd', 'email', 'list6@example.test', 'dedupe_key', 'list6', 'items', pg_temp.ref(d))) ->> 'id')::uuid id from q1;
select test.eq('a business list under the threshold is an online request', (select kind from app.lead where id = (select id from l6)), 'sell');
update app.quote set contact_email = 'list6@example.test', created_at = now() - interval '2 hours' where id in (select quote_id from app.lead_item where lead_id = (select id from l6));
select app.leads_tick();
select test.ok('a quote sent in a list gets no "finish your request" email', not exists (select 1 from app.notification_outbox where code = 'sell_continue_request' and to_address = 'list6@example.test'));
update app.setting s set value = k.value from keep96 k where k.key = s.key;
