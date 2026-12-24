-- Release 2: one offer per request, acceptance with the bill of sale, expiry back to a lead, intake and the final
-- offer, the ID and IMEI gates on a payout, approval limits with no self-approval, the day's ledger, the seller's own view.
select test.suite('sales');
-- these sales are graded with the short grade form; the device test has its own suite (39)
update app.setting set value = 'false' where key = 'device_test_required';
update app.device_price set set_on = current_date, active = true where true; update app.device_model set active = true where slug = 'iphone-15';
select test.mk_staff('fin', 'finance'); select test.mk_staff('fin2', 'finance'); select test.mk_staff('admin2', 'admin');
create function pg_temp.door(p_who text, p_call text, p_name text, p jsonb default '{}') returns jsonb language sql as $$ select app.door(test.id('staff:' || p_who), 'aal2', p_call, p_name, p) $$;
create function pg_temp.lead(p_key text, p_email text, p_model text default 'iphone-15', p_cond text default 'like-new') returns uuid language sql as $$
  select (app.lead_capture(jsonb_build_object('kind', 'sell', 'name', 'Sam Seller', 'email', p_email, 'phone', '+15550100' || (100 + floor(random() * 800))::integer, 'dedupe_key', p_key, 'device', '{"route":"mail"}'::jsonb,
    'quote_id', app.quote_make(jsonb_build_object('model', p_model, 'storage', '128GB', 'condition', p_cond)) ->> 'quote_id')) ->> 'id')::uuid $$;
create function pg_temp.sign(p_token text, p_method text default 'etransfer') returns jsonb language sql as $$
  select app.seller_act(p_token, null, null, 'accept', jsonb_build_object('name', 'Sam Q Seller', 'address', '{"line1":"1 Example St","city":"Toronto","province":"ON","postal":"M5V 1A1"}'::jsonb,
    'payout_method', p_method, 'payout_detail', 'pay@example.test', 'declares', '{"owner":true,"not_stolen":true,"signed_out":true,"truthful":true}'::jsonb)) $$;

-- one offer per request
create temp table s1 as select pg_temp.lead('s1', 'one@example.test') lead_id;
select pg_temp.door('sales', 'staff_do', 'offer_create', jsonb_build_object('lead_id', (select lead_id from s1)));
select test.eq('an offer is made at the frozen quote price', (select offer_cents from app.sale where lead_id = (select lead_id from s1)), 52000);
select test.throws('a second offer cannot exist for the same request', format($$select pg_temp.door('sales', 'staff_do', 'offer_create', '{"lead_id":"%s"}')$$, (select lead_id from s1)), 'already has its offer');
select test.throws('Intake cannot make an offer', format($$select pg_temp.door('intake', 'staff_do', 'offer_create', '{"lead_id":"%s"}')$$, (select lead_id from s1)), 'Sales and administrators');
create temp table s1b as select pg_temp.lead('s1b', 'margin@example.test') lead_id;
select test.throws('Sales cannot offer far above the price table', format($$select pg_temp.door('sales', 'staff_do', 'offer_create', '{"lead_id":"%s","unit_cents":90000}')$$, (select lead_id from s1b)), 'Ask an Admin');
select test.lives('an Admin can', format($$select pg_temp.door('admin', 'staff_do', 'offer_create', '{"lead_id":"%s","unit_cents":90000}')$$, (select lead_id from s1b)));
select pg_temp.door('sales', 'staff_do', 'offer_send', jsonb_build_object('id', (select id from app.sale where lead_id = (select lead_id from s1))));
select test.ok('sending the offer emails offer_ready and marks the lead quoted', exists (select 1 from app.notification_outbox where code = 'offer_ready' and to_address = 'one@example.test') and (select status = 'quoted' from app.lead where id = (select lead_id from s1)));
select test.throws('a sale moves only along the status flow', format($$update app.sale set status = 'paid_out' where lead_id = '%s'$$, (select lead_id from s1)), 'cannot go from');

-- acceptance: signed on one page, accepted everywhere at once
select test.throws('signing needs every declaration', format($$select app.seller_act('%s', null, null, 'accept', '{"name":"Sam Q Seller","address":{"line1":"1 Example St","city":"Toronto","province":"ON","postal":"M5V1A1"},"payout_method":"etransfer","payout_detail":"pay@example.test","declares":{"owner":true}}')$$, (select token from app.sale where lead_id = (select lead_id from s1))), 'four declarations');
select test.throws('a payout method that is switched off cannot be chosen', format($$select pg_temp.sign('%s', 'crypto')$$, (select token from app.sale where lead_id = (select lead_id from s1))), 'how you want to be paid');
select pg_temp.sign((select token from app.sale where lead_id = (select lead_id from s1)));
select test.ok('the sale is accepted, the lead is won, the bill of sale is stored with its fingerprint', (select status = 'accepted' and accepted_by = 'seller' from app.sale where lead_id = (select lead_id from s1)) and (select status = 'won' from app.lead where id = (select lead_id from s1))
  and (select sha256 = encode(sha256(convert_to(body, 'UTF8')), 'hex') and body like '%Sam Q Seller%' and body like '%$520%' and body not like '%{{%' from app.agreement where sale_id = (select id from app.sale where lead_id = (select lead_id from s1))));
select test.throws('a signed agreement cannot be changed', $$update app.agreement set signer_name = 'X' where true$$, 'cannot be changed');
select test.ok('the seller gets the signed copy, an account and the ID request', (select count(*) from app.notification_outbox where to_address = 'one@example.test' and code in ('bill_of_sale_signed', 'seller_account_created', 'seller_identity_needed')) = 3);
select test.throws('an answered offer cannot be accepted again', format($$select pg_temp.sign('%s')$$, (select token from app.sale where lead_id = (select lead_id from s1))), 'already been answered');
select test.eq('the request page points at the sale', (select app.my_request(l.token) ->> 'sale_token' from app.lead l where l.id = (select lead_id from s1)), (select token from app.sale where lead_id = (select lead_id from s1)));

-- expiry: the seller is told and the request becomes a lead again
create temp table s2 as select pg_temp.lead('s2', 'two@example.test') lead_id;
select pg_temp.door('sales', 'staff_do', 'offer_create', jsonb_build_object('lead_id', (select lead_id from s2)));
select pg_temp.door('sales', 'staff_do', 'offer_send', jsonb_build_object('id', (select id from app.sale where lead_id = (select lead_id from s2))));
update app.sale set expires_at = now() + interval '1 day', offered_at = now() - interval '2 days' where lead_id = (select lead_id from s2);
select test.eq('the reminder goes once before the last day', (app.sales_tick() ->> 'reminded')::integer + (app.sales_tick() ->> 'reminded')::integer, 1);
update app.sale set expires_at = now() - interval '1 minute' where lead_id = (select lead_id from s2);
select test.eq('an offer past its window expires', (app.sales_tick() ->> 'expired')::integer, 1);
select test.ok('offer_expired is sent and the request is an open, unowned lead again', exists (select 1 from app.notification_outbox where code = 'offer_expired' and to_address = 'two@example.test')
  and (select status = 'contacted' and owner_id is null and next_step like 'Offer expired%' from app.lead where id = (select lead_id from s2)) and (select status = 'expired' from app.sale where lead_id = (select lead_id from s2)));
select test.throws('an expired offer cannot be accepted', format($$select pg_temp.sign('%s')$$, (select token from app.sale where lead_id = (select lead_id from s2))), 'passed its last day');
select test.lives('Sales can reopen it', format($$select pg_temp.door('sales', 'staff_do', 'offer_send', '{"id":"%s"}')$$, (select id from app.sale where lead_id = (select lead_id from s2))));

-- accept now: a valid quote is taken online with no staff step
create temp table s3 as select pg_temp.lead('s3', 'three@example.test') lead_id;
select test.ok('the request page offers accept now', (select (app.my_request(token) ->> 'can_accept_now')::boolean from app.lead where id = (select lead_id from s3)));
create temp table s3t as select app.accept_now((select token from app.lead where id = (select lead_id from s3))) ->> 'token' t;
select test.ok('accept now makes the one offer at the quote price', (select status = 'offered' and offer_cents = 52000 from app.sale where token = (select t from s3t)) and (app.accept_now((select token from app.lead where id = (select lead_id from s3))) ->> 'token') = (select t from s3t));

-- label, receive by code, grade
create temp table sale1 as select * from app.sale where lead_id = (select lead_id from s1);
select test.throws('Sales cannot receive a device', format($$select pg_temp.door('sales', 'staff_do', 'intake_receive', '{"code":"%s"}')$$, (select code from sale1)), 'Intake and administrators');
select pg_temp.door('intake', 'staff_do', 'label_set', jsonb_build_object('id', (select id from sale1), 'tracking', '1234 5678 9012 3456'));
select test.ok('the label email goes with the tracking number', (select vars ->> 'tracking' = '1234567890123456' from app.notification_outbox where code = 'device_label_ready' and to_address = 'one@example.test'));
select test.throws('an unknown code is refused in plain words', $$select pg_temp.door('intake', 'staff_do', 'intake_receive', '{"code":"BB-ZZZZZZ"}')$$, 'No sale has that code');
select pg_temp.door('intake', 'staff_do', 'intake_receive', jsonb_build_object('code', lower(substr((select code from sale1), 4))));
select test.ok('scanning the code receives the device and tells the seller', (select status = 'received' and received_by = test.id('staff:intake') from app.sale where id = (select id from sale1)) and exists (select 1 from app.notification_outbox where code = 'device_received' and to_address = 'one@example.test'));
select test.throws('a second scan says it is already received', format($$select pg_temp.door('intake', 'staff_do', 'intake_receive', '{"code":"%s"}')$$, (select code from sale1)), 'already received');
select test.throws('a wrong IMEI is refused', format($$select pg_temp.door('intake', 'staff_do', 'intake_grade', '{"device_id":"%s","condition":"good","imei":"490154203237519","lock_state":"none"}')$$, (select id from app.sale_device where sale_id = (select id from sale1))), 'not valid');
select pg_temp.door('intake', 'staff_do', 'intake_grade', jsonb_build_object('device_id', (select id from app.sale_device where sale_id = (select id from sale1)), 'condition', 'good', 'imei', '490154203237518', 'lock_state', 'none', 'wipe_method', 'factory_reset', 'note', 'Scratches on the back glass'));
select test.eq('a lower grade is priced from the table at that grade', (select final_unit_cents from app.sale_device where sale_id = (select id from sale1)),
  (select dp.price_cents from app.device_price dp join app.device_model m on m.id = dp.model_id where m.slug = 'iphone-15' and dp.storage = '128GB' and dp.condition = 'good'));
select test.throws('finishing needs an inspection photo', format($$select pg_temp.door('intake', 'staff_do', 'intake_finish', '{"id":"%s","reason":"Scratches"}')$$, (select id from sale1)), 'inspection photo');
select app.document_add(jsonb_build_object('kind', 'intake_photo', 'sale_id', (select id from sale1), 'key', 'intake/2026/11/a.jpg', 'content_type', 'image/jpeg', 'bytes', 1000, 'sha256', 'x', 'staff_id', test.id('staff:intake')));
select test.throws('a lower price needs its evidence (release 5)', format($$select pg_temp.door('intake', 'staff_do', 'intake_finish', '{"id":"%s","reason":"Scratches"}')$$, (select id from sale1)), 'Attach the evidence');
-- this sale keeps its IMEI check pending for the payout gates below, so an Admin goes ahead with a written reason
select test.throws('a lower final offer needs its reason', format($$select pg_temp.door('admin2', 'staff_do', 'intake_finish', '{"id":"%s","evidence_override":"Photos kept on the bench camera for this test"}')$$, (select id from sale1)), 'why the final offer is lower');
select pg_temp.door('admin2', 'staff_do', 'intake_finish', jsonb_build_object('id', (select id from sale1), 'reason', 'Scratches on the back glass, so the grade is Good.', 'evidence_override', 'Photos kept on the bench camera for this test'));
select test.ok('the override is in the audit log', exists (select 1 from app.audit_log where action = 'deduction_evidence_override' and subject = (select code from app.sale where id = (select id from sale1))));
select test.ok('a grade lower than quoted creates a final offer and final_offer_ready', (select status = 'final_offer_sent' and final_cents < offer_cents from app.sale where id = (select id from sale1)) and exists (select 1 from app.notification_outbox where code = 'final_offer_ready' and to_address = 'one@example.test'));
select test.eq('no payout exists before the seller answers', (select count(*) from app.payout where sale_id = (select id from sale1)), 0::bigint);
select app.seller_act((select token from sale1), null, null, 'final_accept', '{"name": "Test Seller", "declares": {"seen": true}}');
select test.ok('accepting the final offer creates a payout due for that amount', (select status = 'due' and amount_cents = (select final_cents from app.sale where id = (select id from sale1)) from app.payout where sale_id = (select id from sale1)) and exists (select 1 from app.notification_outbox where code = 'staff_payout_due'));

-- the gates: ID approved and IMEI clear before any payout
select test.throws('a payout is blocked until the ID is approved and the IMEI check is clear', format($$select pg_temp.door('fin', 'staff_do', 'payout_prepare', '{"id":"%s"}')$$, (select id from app.payout where sale_id = (select id from sale1))), 'ID is not approved');
select test.ok('both blockers are named', (select app.payout_blockers((select id from sale1)) @> array['The seller''s ID is not approved', 'The IMEI check is not clear for every device']));
select app.document_add(jsonb_build_object('kind', 'id_front', 'sale_id', (select id from sale1), 'key', 'id/2026/11/a.jpg', 'content_type', 'image/jpeg', 'bytes', 1000, 'sha256', 'y'));
select test.ok('an uploaded ID joins the review queue and Finance is told', (select count(*) from app.identity_check where status = 'pending') = 1 and exists (select 1 from app.notification_outbox where code = 'staff_identity_review'));
select test.throws('Sales cannot review an ID', format($$select pg_temp.door('sales', 'staff_do', 'identity_review', '{"id":"%s","approve":true}')$$, (select id from app.identity_check where status = 'pending')), 'Finance and administrators');
select test.ok('Sales and Intake cannot open an ID image, Finance can', app.document_open((select id from app.document where kind = 'id_front'), test.id('staff:sales'), null, null) is null and app.document_open((select id from app.document where kind = 'id_front'), test.id('staff:intake'), null, null) is null
  and app.document_open((select id from app.document where kind = 'id_front'), test.id('staff:fin'), null, null) is not null and app.document_open((select id from app.document where kind = 'id_front'), null, null, (select token from sale1)) is null);
select pg_temp.door('fin', 'staff_do', 'identity_review', jsonb_build_object('id', (select id from app.identity_check where status = 'pending'), 'approve', true));
select test.throws('still blocked on the IMEI check', format($$select pg_temp.door('fin', 'staff_do', 'payout_prepare', '{"id":"%s"}')$$, (select id from app.payout where sale_id = (select id from sale1))), 'IMEI check is not clear');
select pg_temp.door('intake', 'staff_do', 'imei_check_set', jsonb_build_object('device_id', (select id from app.sale_device where sale_id = (select id from sale1)), 'result', 'clear', 'note', 'Checked on the national blacklist site'));
select test.eq('with both clear nothing blocks the payout', coalesce(array_length(app.payout_blockers((select id from sale1)), 1), 0), 0);
-- ID images purge on schedule
select test.eq('an ID image is not purged before its date', jsonb_array_length(app.documents_purge_take(10)), 0);
update app.document set purge_after = now() - interval '1 minute' where kind = 'id_front';
select test.eq('it is due once the retention days pass', jsonb_array_length(app.documents_purge_take(10)), 1);
select app.documents_purged(array(select id from app.document where kind = 'id_front'));
select test.ok('a purged file can no longer be opened by anyone', app.document_open((select id from app.document where kind = 'id_front'), test.id('staff:fin'), null, null) is null);

-- payouts: the Finance limit, no self-approval, the day's ledger
select pg_temp.door('admin', 'admin_do', 'setting_set', '{"key":"payout_finance_limit_cents","value":10000}');
select pg_temp.door('fin', 'staff_do', 'payout_prepare', jsonb_build_object('id', (select id from app.payout where sale_id = (select id from sale1))));
select test.throws('a payout over the Finance limit cannot be sent without approval', format($$select pg_temp.door('fin', 'staff_do', 'payout_send', '{"id":"%s","reference":"CA1234"}')$$, (select id from app.payout where sale_id = (select id from sale1))), 'waits for an Admin approval');
select test.throws('Finance cannot approve it', format($$select pg_temp.door('fin2', 'staff_do', 'payout_approve', '{"id":"%s"}')$$, (select id from app.payout where sale_id = (select id from sale1))), 'needs an Admin');
update app.payout set prepared_by = test.id('staff:admin') where sale_id = (select id from sale1);
select test.throws('self-approval is refused', format($$select pg_temp.door('admin', 'staff_do', 'payout_approve', '{"id":"%s"}')$$, (select id from app.payout where sale_id = (select id from sale1))), 'someone else must approve');
select pg_temp.door('admin2', 'staff_do', 'payout_approve', jsonb_build_object('id', (select id from app.payout where sale_id = (select id from sale1))));
select test.throws('a payout needs its bank reference', format($$select pg_temp.door('fin', 'staff_do', 'payout_send', '{"id":"%s"}')$$, (select id from app.payout where sale_id = (select id from sale1))), 'reference is required');
select pg_temp.door('fin', 'staff_do', 'payout_send', jsonb_build_object('id', (select id from app.payout where sale_id = (select id from sale1)), 'reference', 'CA1234XY'));
select test.ok('sending pays the sale out and tells the seller', (select status = 'paid_out' from app.sale where id = (select id from sale1)) and exists (select 1 from app.notification_outbox where code = 'payout_sent' and to_address = 'one@example.test'));
select test.eq('the ledger balance for the day equals the sum of sent payouts', (pg_temp.door('fin', 'staff_read', 'payouts_list') #>> '{days,0,ledger_cents}')::integer, (select sum(amount_cents)::integer from app.payout where status = 'sent'));
select test.eq('a day that matches the bank reconciles', pg_temp.door('fin', 'staff_do', 'payout_day_reconcile', jsonb_build_object('day', (now() at time zone 'America/Toronto')::date, 'bank_cents', (select sum(amount_cents) from app.payout where status = 'sent'))) ->> 'matched', 'true');
select test.eq('a day that does not is flagged', pg_temp.door('fin', 'staff_do', 'payout_day_reconcile', jsonb_build_object('day', (now() at time zone 'America/Toronto')::date, 'bank_cents', 1)) ->> 'matched', 'false');
select test.throws('a correction is Admin only', format($$select pg_temp.door('fin', 'admin_do', 'payout_correct', '{"sale_id":"%s","amount_cents":-1000,"note":"x"}')$$, (select id from sale1)), 'administrators');
select test.ok('the home stats now come from real sales', (app.public_site() ->> 'stats_devices_bought')::integer = 1 and (app.public_site() ->> 'stats_sellers_paid')::integer = 1);

-- a declined final offer becomes a return
select app.seller_act((select t from s3t), null, null, 'accept', jsonb_build_object('name', 'Tia Three', 'address', '{"line1":"3 Example St","city":"Ottawa","province":"ON","postal":"K1A0B1"}'::jsonb, 'payout_method', 'etransfer', 'payout_detail', 'three@example.test', 'declares', '{"owner":true,"not_stolen":true,"signed_out":true,"truthful":true}'::jsonb));
create temp table sale3 as select * from app.sale where token = (select t from s3t);
select pg_temp.door('intake', 'staff_do', 'intake_receive', jsonb_build_object('code', (select code from sale3)));
select pg_temp.door('intake', 'staff_do', 'intake_grade', jsonb_build_object('device_id', (select id from app.sale_device where sale_id = (select id from sale3)), 'condition', 'broken', 'serial', 'f2lxk0abcd', 'lock_state', 'none', 'note', 'The screen is cracked across.'));
select pg_temp.door('intake', 'staff_do', 'imei_check_set', jsonb_build_object('device_id', (select id from app.sale_device where sale_id = (select id from sale3)), 'result', 'clear', 'note', 'Checked on the national blacklist site'));
select app.document_add(jsonb_build_object('kind', 'intake_photo', 'sale_id', (select id from sale3), 'key', 'intake/2026/11/b2.jpg', 'content_type', 'image/jpeg', 'bytes', 1000, 'sha256', 'z2', 'staff_id', test.id('staff:intake')));
select app.document_add(jsonb_build_object('kind', 'intake_photo', 'sale_id', (select id from sale3), 'key', 'intake/2026/11/b.jpg', 'content_type', 'image/jpeg', 'bytes', 1000, 'sha256', 'z', 'staff_id', test.id('staff:intake')));
select pg_temp.door('intake', 'staff_do', 'intake_finish', jsonb_build_object('id', (select id from sale3), 'reason', 'The screen is cracked.'));
select app.seller_act((select t from s3t), null, null, 'final_decline', '{}');
select test.ok('declining starts a free return with a due day, a to-do and a staff alert', (select status = 'return_due' and return_due_by is not null from app.sale where id = (select id from sale3)) and exists (select 1 from app.todo where source = 'sale_return:' || (select id from sale3) and done_at is null)
  and exists (select 1 from app.alert where code = 'staff_final_offer_declined') and not exists (select 1 from app.payout where sale_id = (select id from sale3)));
select pg_temp.door('intake', 'staff_do', 'return_ship', jsonb_build_object('id', (select id from sale3), 'tracking', 'RT123456789CA'));
select test.ok('shipping it back closes the sale as returned and tells the seller', (select status = 'returned' from app.sale where id = (select id from sale3)) and exists (select 1 from app.notification_outbox where code = 'device_returned' and to_address = 'three@example.test'));
-- a locked device cannot be bought
create temp table s4 as select pg_temp.lead('s4', 'four@example.test') lead_id;
create temp table s4t as select app.accept_now((select token from app.lead where id = (select lead_id from s4))) ->> 'token' t;
select app.seller_act((select t from s4t), null, null, 'accept', jsonb_build_object('name', 'Finn Four', 'address', '{"line1":"4 Example St","city":"Toronto","province":"ON","postal":"M5V1A1"}'::jsonb, 'payout_method', 'etransfer', 'payout_detail', 'four@example.test', 'declares', '{"owner":true,"not_stolen":true,"signed_out":true,"truthful":true}'::jsonb));
select pg_temp.door('intake', 'staff_do', 'intake_receive', jsonb_build_object('code', (select code from app.sale where token = (select t from s4t))));
select test.eq('the same IMEI on a second sale is flagged', pg_temp.door('intake', 'staff_do', 'intake_grade', jsonb_build_object('device_id', (select d.id from app.sale_device d join app.sale s on s.id = d.sale_id where s.token = (select t from s4t)), 'condition', 'like-new', 'imei', '490154203237518', 'lock_state', 'activation_lock')) ->> 'duplicate_of', (select code from sale1));
select test.eq('a device with its activation lock on is worth nothing', (select d.final_unit_cents from app.sale_device d join app.sale s on s.id = d.sale_id where s.token = (select t from s4t)), 0);
select test.throws('a flagged device is cleared by an Admin only', format($$select pg_temp.door('intake', 'staff_do', 'imei_check_set', '{"device_id":"%s","result":"clear","note":"looks fine"}')$$, (select d.id from app.sale_device d join app.sale s on s.id = d.sale_id where s.token = (select t from s4t))), 'Admin only');

-- the seller's own view
select test.ok('a seller reads their own sale', app.seller_sale((select seller_id from app.sale where id = (select id from sale1)), (select id from sale1)) ->> 'code' = (select code from sale1));
select test.ok('a seller cannot read another seller''s sale', app.seller_sale((select seller_id from app.sale where id = (select id from sale3)), (select id from sale1)) is null);
select test.throws('nor act on it', format($$select app.seller_act(null, '%s', '%s', 'message', '{"body":"hello there"}')$$, (select seller_id from app.sale where id = (select id from sale3)), (select id from sale1)), 'not found');
select test.ok('the seller view carries no staff notes and no full reference', not (app.sale_public((select token from sale1)) ? 'notes') and length(app.sale_public((select token from sale1)) #>> '{payout,reference}') <= 6);
select test.ok('Intake sees no contact or payout details on a sale; Finance does', (pg_temp.door('intake', 'staff_read', 'sale_get', jsonb_build_object('id', (select id from sale1))) ->> 'email') is null and (pg_temp.door('intake', 'staff_read', 'sale_get', jsonb_build_object('id', (select id from sale1))) ->> 'payout_detail') is null
  and (pg_temp.door('fin', 'staff_read', 'sale_get', jsonb_build_object('id', (select id from sale1))) ->> 'payout_detail') = 'pay@example.test');
-- seller sign-in pieces
select app.seller_link_request('one@example.test', 'sign_in');
select test.ok('a sign-in link is emailed and works once', (select app.seller_link_use(vars ->> 'link_token', 'sign_in') = (select seller_id from app.sale where id = (select id from sale1)) and app.seller_link_use(vars ->> 'link_token', 'sign_in') is null from app.notification_outbox where code = 'account_sign_in_link' and to_address = 'one@example.test' order by created_at desc limit 1));
select test.eq('asking for a link for an unknown address sends nothing', (select count(*) from app.notification_outbox where to_address = 'nobody@example.test'), 0::bigint) from (select app.seller_link_request('nobody@example.test', 'sign_in')) x;
select app.seller_profile_save((select seller_id from app.sale where id = (select id from sale1)), '{"payout_method":"etransfer","payout_detail":"new@example.test"}');
select test.ok('changing payout details sends a security notice', exists (select 1 from app.notification_outbox where code = 'account_security_notice' and to_address = 'one@example.test'));
select test.throws('an account with a sale in progress cannot be deleted', format($$select app.seller_delete('%s')$$, (select seller_id from app.sale where token = (select t from s4t))), 'sale in progress');
select app.seller_delete((select seller_id from app.sale where id = (select id from sale3)));
select test.ok('deleting an account removes the person and keeps the sale record', (select name is null and email like 'deleted-%' from app.seller where id = (select seller_id from app.sale where id = (select id from sale3))) and (select contact = '{}'::jsonb from app.sale where id = (select id from sale3)));

-- payout methods: e-Transfer by default, direct deposit while Airwallex payouts are on (0077), the old site's other methods as switches that are off
select test.eq('copy names Interac e-Transfer and direct deposit by default', app.public_site() ->> 'payout_methods_text', 'Interac e-Transfer or direct deposit to your bank account');
select test.eq('cash, crypto and cheque exist as settings and are off', (select count(*) from app.setting where key in ('payout_cash_enabled', 'payout_crypto_enabled', 'payout_cheque_enabled') and value = 'false'), 3::bigint);
select pg_temp.door('admin', 'admin_do', 'setting_set', '{"key":"payout_cheque_enabled","value":true}');
select pg_temp.door('admin', 'admin_do', 'setting_set', '{"key":"payout_crypto_enabled","value":true}');
select test.eq('switching methods on changes the copy by itself', app.public_site() ->> 'payout_methods_text', 'Interac e-Transfer, crypto, cheque or direct deposit to your bank account');
-- texts, digests, data health, the hub
select test.throws('a text never names the business', format($$select pg_temp.door('sales', 'staff_do', 'sale_text_send', '{"id":"%s","body":"Hi from BuyBack, your label is ready"}')$$, (select id from app.sale where token = (select t from s4t))), 'business name out');
select pg_temp.door('sales', 'staff_do', 'sale_text_send', jsonb_build_object('id', (select id from app.sale where token = (select t from s4t)), 'body', 'Your device arrived today.'));
-- release 5: texts about a sale that moved on are dropped before texts are taken
select app.texts_tidy();
select test.ok('a text is queued for the hub gateway, signed with the sender''s first name', (select body like 'Your device arrived today. - %' and staff_name <> '' from app.text_outbox where code is null) and jsonb_array_length(app.texts_due(50)) = (select count(*) from app.text_outbox where status = 'queued'));
select test.ok('the morning digest goes to staff with work waiting, once a day', app.digests_send() > 0 and app.digests_send() >= 0 and (select count(*) from app.notification_outbox where code like 'staff_digest_%') = (select count(distinct to_address) from app.notification_outbox where code like 'staff_digest_%'));
update app.sale set received_at = now() - interval '3 days' where token = (select t from s4t);
select app.data_health_run();
select test.ok('data health finds a device left on the bench and opens one to-do', (select found from app.data_health where code = 'bench_slow') = 1 and (select count(*) from app.todo where source = 'sale_health:bench_slow' and done_at is null) = 1);
select test.ok('sales are the hub''s orders with a status group', (select bool_and(r ->> 'kind' = 'sale' and r ->> 'status_group' in ('new', 'active', 'waiting', 'done', 'cancelled') and r ->> 'number' like 'BB-%') from jsonb_array_elements(app.internal_orders(50, null, null)) r));
select test.eq('the hub money summary reports payouts', (app.internal_money((now() at time zone 'America/Toronto')::date - 1, (now() at time zone 'America/Toronto')::date, false) ->> 'payouts_cents')::integer, (select sum(amount_cents)::integer from app.payout where status = 'sent'));
select test.ok('a caller on a sale is matched for the shared line', (select app.customer_lookup(contact ->> 'phone') #>> '{items,0,kind}' = 'sale' from app.sale where token = (select t from s4t)));
select test.ok('the hub can note a sale', (app.internal_action(test.id('staff:sales'), 'order.note', jsonb_build_object('id', (select id from sale1)), '{"note":"Called the seller"}') ->> 'ok')::boolean);
select test.ok('an Admin can view a seller''s portal as the seller sees it', (pg_temp.door('admin', 'admin_read', 'seller_view', jsonb_build_object('seller_id', (select seller_id from app.sale where id = (select id from sale1)))) #>> '{home,email}') = 'one@example.test');
select test.ok('view-as is audited', exists (select 1 from app.audit_log where action = 'view_as_seller'));
select test.ok('the dashboard counts the funnel', (pg_temp.door('sales', 'staff_read', 'sales_dashboard') #>> '{funnel,paid}')::integer = 1);
update app.setting set value = 'true' where key = 'device_test_required';
