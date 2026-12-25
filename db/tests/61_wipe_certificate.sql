-- 0105: how a device was erased, the data-wipe certificate, and the seller's get-ready ticks.
select test.suite('wipe certificate');
select test.mk_staff('wc_intake', 'intake'); select test.mk_staff('wc_fin', 'finance'); select test.mk_staff('wc_sales', 'sales');
create function pg_temp.d(p_who text, p_name text, p jsonb default '{}', p_call text default 'staff_do') returns jsonb language sql as $$ select app.door(test.id('staff:' || p_who), 'aal2', p_call, p_name, p) $$;
insert into app.seller (id, email, name, payout_method, payout_detail, id_verified_until) values (test.id('wc-seller'), 'wcseller@example.test', 'Wren Example', 'etransfer', 'wcseller@example.test', now() + interval '1 year');
insert into app.sale (id, code, title, quantity, offer_cents, final_cents, kind, status, seller_id, expires_at, offered_at, received_at, contact) values
  (test.id('wc-a'), 'BB-WCA001', 'MacBook Air', 1, 40000, null, 'online', 'received', test.id('wc-seller'), now(), now(), now(), '{"name": "Wren Example", "email": "wcseller@example.test"}'),
  (test.id('wc-b'), 'BB-WCB001', '3 devices', 3, 60000, 40000, 'bulk', 'inspected', test.id('wc-seller'), now(), now(), now(), '{"name": "Wren Example", "email": "wcseller@example.test", "company": "Example Inc"}'),
  (test.id('wc-c'), 'BB-WCC001', 'iPhone 13', 1, 30000, null, 'online', 'accepted', test.id('wc-seller'), now(), now(), null, '{"name": "Wren Example", "email": "wcseller@example.test"}');
insert into app.sale_device (id, sale_id, n, model_id, model_name, storage, quoted_condition, unit_cents, graded_condition, graded_at, final_unit_cents, serial, imei_check, missing) values
  (test.id('wc-a1'), test.id('wc-a'), 1, (select id from app.device_model where type_id = 'macbook' order by sort limit 1), 'MacBook Air', '256GB', 'good', 40000, null, null, null, null, 'pending', false),
  (test.id('wc-b1'), test.id('wc-b'), 1, null, 'iPhone 12', '64GB', 'good', 20000, 'good', now(), 20000, 'WCSERIAL1', 'clear', false),
  (test.id('wc-b2'), test.id('wc-b'), 2, null, 'iPhone 12', '64GB', 'good', 20000, 'good', now(), 20000, 'WCSERIAL2', 'clear', false),
  (test.id('wc-b3'), test.id('wc-b'), 3, null, 'iPhone 12', '64GB', 'good', 20000, null, now(), 0, null, 'pending', true),
  (test.id('wc-c1'), test.id('wc-c'), 1, null, 'iPhone 13', '128GB', 'good', 30000, null, null, null, null, 'pending', false);
insert into app.agreement (sale_id, kind, template_version, body, sha256, signer_name, declarations) select id, 'bill_of_sale', 1, 'Bill of sale', 'aa', 'Wren Example', '{}' from app.sale where id in (test.id('wc-a'), test.id('wc-b'), test.id('wc-c'));
create function pg_temp.pay(p_sale uuid) returns void language plpgsql as $$ declare v uuid;
begin
  insert into app.payout (sale_id, seller_id, amount_cents, method, status, needs_approval) values (p_sale, test.id('wc-seller'), (select final_cents from app.sale where id = p_sale), 'etransfer', 'ready', false) on conflict do nothing;
  select id into v from app.payout where sale_id = p_sale and kind = 'payout';
  update app.payout set status = 'ready' where id = v;
  perform pg_temp.d('wc_fin', 'payout_send', jsonb_build_object('id', v, 'reference', 'WCREF1234'));
end $$;

-- the grade form names the method
select test.throws('a device cannot be ticked erased with no method', $$select pg_temp.d('wc_intake', 'intake_grade', jsonb_build_object('device_id', test.id('wc-a1'), 'condition', 'good', 'serial', 'WCSERIALA', 'lock_state', 'none', 'wiped', true))$$, 'Say how it was erased');
select test.throws('a device is not destroyed at grading', $$select pg_temp.d('wc_intake', 'intake_grade', jsonb_build_object('device_id', test.id('wc-a1'), 'condition', 'good', 'serial', 'WCSERIALA', 'lock_state', 'none', 'wipe_method', 'destroyed'))$$, 'Choose how');
select pg_temp.d('wc_intake', 'intake_grade', jsonb_build_object('device_id', test.id('wc-a1'), 'condition', 'good', 'serial', 'WCSERIALA', 'lock_state', 'none', 'wipe_method', ''));
select test.ok('an empty method means not erased', (select not wiped and wipe_method is null and wiped_at is null from app.sale_device where id = test.id('wc-a1')));
select pg_temp.d('wc_intake', 'intake_grade', jsonb_build_object('device_id', test.id('wc-a1'), 'condition', 'good', 'serial', 'WCSERIALA', 'lock_state', 'none', 'wipe_method', 'drive_erased'));
select test.ok('the method, the time and the role are kept', (select wiped and wipe_method = 'drive_erased' and wiped_at is not null and wiped_by = test.id('staff:wc_intake') and wiped_role = 'intake' from app.sale_device where id = test.id('wc-a1')));
select test.throws('Sales cannot record an erasure', $$select pg_temp.d('wc_sales', 'intake_wipe', jsonb_build_object('device_id', test.id('wc-a1'), 'wipe_method', 'factory_reset'))$$, 'for Intake');
select test.throws('a device cannot be destroyed before its seller is paid', $$select pg_temp.d('wc_intake', 'intake_wipe', jsonb_build_object('device_id', test.id('wc-a1'), 'wipe_method', 'destroyed'))$$, 'only after its seller is paid');
select test.ok('there is no certificate before the sale is paid', app.wipe_certificate_copy((select token from app.sale where id = test.id('wc-a'))) is null and not exists (select 1 from app.wipe_certificate where sale_id = test.id('wc-a')));

-- one device, erased before the payout: the certificate comes with the payout
update app.sale set status = 'inspected', final_cents = 40000, inspected_at = now() where id = test.id('wc-a');
update app.sale_device set imei_check = 'clear' where id = test.id('wc-a1');
select pg_temp.pay(test.id('wc-a'));
create temp table wc as select app.wipe_certificate_copy((select token from app.sale where id = test.id('wc-a'))) v;
select test.ok('the paid sale has a certificate with the model, last four, method and role, and no name', (select (v #>> '{devices,0,model}') = 'MacBook Air' and (v #>> '{devices,0,id_tail}') = 'IALA' and (v #>> '{devices,0,method}') = 'drive_erased' and (v #>> '{devices,0,role}') = 'intake' and v::text !~* 'wren|example|WCSERIALA' from wc));
select test.ok('the seller is told by email and in the account, once, after the payout email', (select count(*) = 1 and max(vars ->> 'certificate_code') = (select v ->> 'code' from wc) from app.notification_outbox where code = 'data_wipe_certificate' and vars ->> 'sale_id' = test.id('wc-a')::text)
  and exists (select 1 from app.seller_notice where code = 'data_wipe_certificate' and seller_id = test.id('wc-seller')));
select test.ok('the public check confirms it with no sale number, device number or name', (select c ->> 'code' = (select v ->> 'code' from wc) and jsonb_array_length(c -> 'devices') = 1 and c::text !~* 'BB-WCA|IALA|wren|intake' from (select app.wipe_certificate_check(lower((select v ->> 'code' from wc))) c) q));
select test.ok('a wrong code confirms nothing', app.wipe_certificate_check('0000-0000-0000-0000') is null and app.wipe_certificate_check('') is null and app.wipe_certificate_check(null) is null);
select test.ok('the sale page carries the certificate and the device family', (select x #>> '{certificate,code}' = (select v ->> 'code' from wc) and x #>> '{devices,0,type}' = 'macbook' from (select app.sale_public((select token from app.sale where id = test.id('wc-a'))) x) q));
select pg_temp.d('wc_intake', 'intake_wipe', jsonb_build_object('device_id', test.id('wc-a1'), 'wipe_method', ''));
select test.ok('taking the record back takes the certificate back at once', app.wipe_certificate_check((select v ->> 'code' from wc)) is null and app.sale_public((select token from app.sale where id = test.id('wc-a'))) -> 'certificate' = 'null'::jsonb);
select pg_temp.d('wc_intake', 'intake_wipe', jsonb_build_object('device_id', test.id('wc-a1'), 'wipe_method', 'destroyed'));
select test.ok('after the payout a device can be destroyed, the code is the same and no second email goes', (select v #>> '{devices,0,method}' = 'destroyed' from (select app.wipe_certificate_check((select v ->> 'code' from wc)) v) q) and (select count(*) = 1 from app.notification_outbox where code = 'data_wipe_certificate' and vars ->> 'sale_id' = test.id('wc-a')::text));
select test.throws('a destroyed device cannot go on sale', $$select pg_temp.d('wc_sales', 'resale_save', jsonb_build_object('device_id', test.id('wc-a1'), 'price_cents', 50000))$$, 'was destroyed');
select test.ok('each change is in the audit log', (select count(*) = 2 from app.audit_log where action = 'device_erased' and subject = 'BB-WCA001'));

-- a bulk sale: no certificate until every bought device is erased, then all of them are listed
select pg_temp.d('wc_intake', 'intake_wipe', jsonb_build_object('device_id', test.id('wc-b1'), 'wipe_method', 'factory_reset'));
select pg_temp.pay(test.id('wc-b'));
select test.ok('one device not erased: no certificate, no email, and a To do for Intake', not exists (select 1 from app.wipe_certificate where sale_id = test.id('wc-b')) and not exists (select 1 from app.notification_outbox where code = 'data_wipe_certificate' and vars ->> 'sale_id' = test.id('wc-b')::text)
  and exists (select 1 from app.todo where source = 'sale_wipe:' || test.id('wc-b') and role = 'intake' and done_at is null));
select pg_temp.d('wc_intake', 'intake_wipe', jsonb_build_object('device_id', test.id('wc-b2'), 'wipe_method', 'factory_reset'));
select test.ok('the last one makes the certificate, lists both, names the missing one apart and closes the To do', (select jsonb_array_length(v -> 'devices') = 2 and v #>> '{left_out,0,why}' = 'not in the shipment' from (select app.wipe_certificate_copy((select token from app.sale where id = test.id('wc-b'))) v) q)
  and exists (select 1 from app.notification_outbox where code = 'data_wipe_certificate' and vars ->> 'sale_id' = test.id('wc-b')::text) and not exists (select 1 from app.todo where source = 'sale_wipe:' || test.id('wc-b') and done_at is null));
select test.throws('a device not graded yet cannot be marked erased', $$select pg_temp.d('wc_intake', 'intake_wipe', jsonb_build_object('device_id', test.id('wc-c1'), 'wipe_method', 'factory_reset'))$$, 'Grade the device first');

-- the get-ready ticks are kept with the sale, not on the phone being erased
select app.seller_act((select token from app.sale where id = test.id('wc-c')), null, null, 'ready', '{"key": "back_up", "on": true}');
select app.seller_act((select token from app.sale where id = test.id('wc-c')), null, null, 'ready', '{"key": "back_up", "on": true}');
select app.seller_act((select token from app.sale where id = test.id('wc-c')), null, null, 'ready', '{"key": "erase", "on": true}');
select app.seller_act((select token from app.sale where id = test.id('wc-c')), null, null, 'ready', '{"key": "erase", "on": false}');
select test.eq('a tick is remembered once and can be taken back', (select ready_steps from app.sale where id = test.id('wc-c')), array['back_up']);
select test.throws('an unknown step is refused', $$select app.seller_act((select token from app.sale where id = test.id('wc-c')), null, null, 'ready', '{"key": "x", "on": true}')$$, 'not found');
select test.throws('the steps close once the device is with us', $$select app.seller_act((select token from app.sale where id = test.id('wc-a')), null, null, 'ready', '{"key": "pack", "on": true}')$$, 'moved on');

-- the same answer again keeps the date of the certificate; a device for sale in the shop is not destroyed
update app.sale_device set wiped_at = now() - interval '5 days' where id = test.id('wc-b1');
select pg_temp.d('wc_intake', 'intake_wipe', jsonb_build_object('device_id', test.id('wc-b1'), 'wipe_method', 'factory_reset'));
select test.ok('the same method again changes no date', (select wiped_at < now() - interval '4 days' from app.sale_device where id = test.id('wc-b1')));
insert into app.resale_item (sale_device_id, title, condition, price_cents, status) values (test.id('wc-b1'), 'iPhone 12', 'good', 30000, 'listed');
select test.throws('a device for sale in the shop cannot be destroyed', $$select pg_temp.d('wc_intake', 'intake_wipe', jsonb_build_object('device_id', test.id('wc-b1'), 'wipe_method', 'destroyed'))$$, 'for sale in the shop');
delete from app.resale_item where sale_device_id = test.id('wc-b1');

-- a carrier-locked device found in a lower grade gets the locked price of that grade (0108)
insert into app.sale (id, code, title, quantity, offer_cents, kind, status, seller_id, expires_at, offered_at, received_at, contact)
  values (test.id('wc-l'), 'BB-WCL001', 'iPhone 13', 1, 100000, 'online', 'received', test.id('wc-seller'), now(), now(), now(), '{"name": "Wren Example", "email": "wcseller@example.test"}');
insert into app.sale_device (id, sale_id, n, model_id, model_name, storage, quoted_condition, unit_cents, carrier_locked, imei_check, missing)
  select test.id('wc-l1'), test.id('wc-l'), 1, m.id, m.name, '128GB', 'like-new', 100000, true, 'pending', false from app.device_model m where m.slug = 'iphone-13';
select set_config('app.via_device_test', '1', false);
select pg_temp.d('wc_intake', 'intake_grade', jsonb_build_object('device_id', test.id('wc-l1'), 'condition', 'good', 'serial', 'WCSERIALL', 'lock_state', 'none', 'wipe_method', 'factory_reset'));
select set_config('app.via_device_test', '', false);
select test.ok('locked and one grade lower: the locked price of that grade', (select d.final_unit_cents = app.locked_price(p.price_cents, true) and d.final_unit_cents < p.price_cents from app.sale_device d join app.device_price p on p.model_id = d.model_id and p.storage = d.storage and p.condition = 'good' where d.id = test.id('wc-l1')));
