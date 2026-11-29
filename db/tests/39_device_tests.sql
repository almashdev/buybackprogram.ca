-- Release 5, part 2: the checklist engine, the seller self-test, the staff device test, the grade and price it gives,
-- the evidence each price change cites, and the seller's signature for the price changes.
select test.suite('device tests');
select test.mk_staff('dt_admin', 'admin'); select test.mk_staff('dt_intake', 'intake'); select test.mk_staff('dt_sales', 'sales'); select test.mk_staff('dt_fin', 'finance');
create function pg_temp.d(p_who text, p_call text, p_name text, p jsonb default '{}') returns jsonb language sql as $$ select app.door(test.id('staff:' || p_who), 'aal2', p_call, p_name, p) $$;
-- a valid IMEI no other suite uses
create function pg_temp.imei(p_tag text) returns text language sql immutable as $$
  with b as (select '35' || lpad((abs(hashtext('dt-' || p_tag)) % 1000000000000)::text, 12, '0') v),
  d as (select sum(case when i % 2 = 0 then (case when x * 2 > 9 then x * 2 - 9 else x * 2 end) else x end) t from (select i, substr(v, i, 1)::integer x from b, generate_series(1, 14) i) q)
  select v || ((10 - t % 10) % 10)::text from b, d $$;
create function pg_temp.photo(p_sale uuid, p_device uuid, p_tag text) returns uuid language sql as $$
  insert into app.document (kind, sale_id, device_id, storage_key, content_type, bytes, sha256, by_staff) values ('intake_photo', p_sale, p_device, 'intake/dt-' || p_tag || '-' || gen_random_uuid(), 'image/jpeg', 100, 'aa', test.id('staff:dt_intake')) returning id $$;
-- answer every open check of a device's staff test the good way, with a photo where one is always needed
create function pg_temp.pass_all(p_device uuid, p_tag text) returns void language plpgsql as $$
declare i jsonb; v jsonb; v_sale uuid := (select sale_id from app.sale_device where id = p_device);
begin
  for i in select x from jsonb_array_elements(pg_temp.d('dt_intake', 'staff_read', 'intake_test_get', jsonb_build_object('device_id', p_device)) -> 'items') x loop
    v := jsonb_build_object('device_id', p_device, 'item', i ->> 'key', 'retested', true);
    if i ->> 'widget' = 'choice' then v := v || jsonb_build_object('choice', (select c ->> 'id' from jsonb_array_elements(i -> 'choices') c where c ->> 'outcome' = 'pass' limit 1));
    elsif i ->> 'key' = 'id_imei' then v := v || jsonb_build_object('outcome', 'pass', 'value', jsonb_build_object('text', pg_temp.imei(p_tag)));
    elsif i ->> 'key' = 'id_imei2' then v := v || jsonb_build_object('choice', 'absent');
    elsif i ->> 'key' = 'bat_cycles' then v := v || jsonb_build_object('choice', 'absent');
    elsif i ->> 'key' = 'id_serial' then v := v || jsonb_build_object('outcome', 'pass', 'value', jsonb_build_object('text', 'f17zk0' || p_tag || 'x1'));
    elsif i ->> 'widget' = 'text' then v := v || jsonb_build_object('outcome', 'pass', 'value', jsonb_build_object('text', 'MLPF3VC/A'));
    elsif i ->> 'widget' = 'number' then v := v || jsonb_build_object('outcome', 'pass', 'value', jsonb_build_object('number', '91'));
    else v := v || jsonb_build_object('outcome', 'pass');
    end if;
    if i ->> 'photo' = 'always' then v := v || jsonb_build_object('doc_ids', jsonb_build_array(pg_temp.photo(v_sale, p_device, p_tag))); end if;
    perform pg_temp.d('dt_intake', 'staff_do', 'intake_test_save', v);
  end loop;
end $$;

insert into app.seller (id, email, name, payout_method, payout_detail, id_verified_until) values (test.id('dt-seller'), 'dtseller@example.test', 'Devon Example', 'etransfer', 'dtseller@example.test', now() + interval '1 year');
insert into app.sale (id, code, title, offer_cents, bonus_cents, choices, status, seller_id, owner_id, expires_at, offered_at, contact) values
  (test.id('dt-a'), 'BB-DTA001', 'iPhone 13, 128GB', 30500, 0, '{}', 'label_sent', test.id('dt-seller'), test.id('staff:dt_sales'), now() + interval '5 days', now(), '{"name": "Devon Example", "email": "dtseller@example.test"}'),
  (test.id('dt-b'), 'BB-DTB001', 'Galaxy phone', 20000, 0, '{}', 'received', test.id('dt-seller'), test.id('staff:dt_sales'), now() + interval '5 days', now(), '{"name": "Devon Example", "email": "dtseller@example.test"}'),
  (test.id('dt-c'), 'BB-DTC001', 'iPhone 13, 128GB', 31500, 1000, '{"box": true}', 'received', test.id('dt-seller'), test.id('staff:dt_sales'), now() + interval '5 days', now(), '{"name": "Devon Example", "email": "dtseller@example.test"}');
insert into app.sale_device (id, sale_id, n, model_id, model_name, storage, quoted_condition, unit_cents) values
  (test.id('dt-a1'), test.id('dt-a'), 1, (select id from app.device_model where slug = 'iphone-13'), 'iPhone 13', '128GB', 'good', 30500),
  (test.id('dt-b1'), test.id('dt-b'), 1, (select m.id from app.device_model m join app.device_price p on p.model_id = m.id and p.storage = '256GB' and p.condition = 'broken' where m.type_id = 'samsung-galaxy' order by m.sort limit 1), 'Galaxy phone', '256GB', 'good', 20000),
  (test.id('dt-c1'), test.id('dt-c'), 1, (select id from app.device_model where slug = 'iphone-13'), 'iPhone 13', '128GB', 'good', 30500);
insert into app.agreement (sale_id, kind, template_version, body, sha256, signer_name, declarations) select id, 'bill_of_sale', 1, 'Bill of sale', 'aa', 'Devon Example', '{}' from app.sale where id in (test.id('dt-a'), test.id('dt-b'), test.id('dt-c'));
update app.setting set value = '1000' where key = 'bonus_box_cents';

-- ---------------------------------------------------------------- the seller self-test
create temp table dt_tok as select app.seller_act((select token from app.sale where id = test.id('dt-a')), null, null, 'test_start', '{}') ->> 'token' t;
select test.ok('the seller starts a self-test from the sale and gets a link of its own', (select t ~ '^[0-9a-f]{32}$' from dt_tok));
select test.ok('the test page gets the model and the tests, and nothing about the person or the price', (select (x ->> 'model_name') = 'iPhone 13' and jsonb_array_length(x -> 'items') > 20 and not (x::text ~* 'devon|example\.test|30500|BB-DTA') from (select app.self_test_get((select t from dt_tok)) x) q));
select test.ok('an iPhone is not asked for NFC', not exists (select 1 from jsonb_array_elements(app.self_test_get((select t from dt_tok)) -> 'items') i where i ->> 'key' = 'nfc'));
select test.ok('a wrong link shows nothing', app.self_test_get('00000000000000000000000000000000') is null and app.self_test_get('x') is null);
select app.self_test_save((select t from dt_tok), '{"item": "touch_grid", "outcome": "pass", "value": {"cells": 60}}');
select app.self_test_save((select t from dt_tok), '{"item": "speaker", "outcome": "fail"}');
select app.self_test_save((select t from dt_tok), '{"item": "vibration", "outcome": "unsupported"}');
select app.self_test_save((select t from dt_tok), '{"item": "battery_shot", "outcome": "pass", "value": {"number": "83"}}');
select app.self_test_save((select t from dt_tok), '{"item": "storage", "choice": "s128"}');
select test.throws('a skipped test needs its reason', format($$select app.self_test_save(%L, '{"item": "gps", "outcome": "skipped"}')$$, (select t from dt_tok)), 'Say why');
select app.self_test_save((select t from dt_tok), '{"item": "gps", "outcome": "skipped", "skip_reason": "I am indoors with no signal"}');
select test.throws('a check that is not in the test is refused', format($$select app.self_test_save(%L, '{"item": "id_imei", "outcome": "pass"}')$$, (select t from dt_tok)), 'not part of this test');
select test.throws('a choice outside the list is refused', format($$select app.self_test_save(%L, '{"item": "storage", "choice": "s9999"}')$$, (select t from dt_tok)), 'Choose one');
select test.throws('a photo from another sale is refused', format($$select app.self_test_save(%L, jsonb_build_object('item', 'imei_shot', 'outcome', 'review', 'doc_ids', jsonb_build_array(%L)))$$, (select t from dt_tok), pg_temp.photo(test.id('dt-b'), null, 'x')), 'not on this sale');
select test.throws('a very long answer is refused', format($$select app.self_test_save(%L, jsonb_build_object('item', 'mic', 'outcome', 'pass', 'value', jsonb_build_object('x', repeat('a', 3000))))$$, (select t from dt_tok)), 'too long');
select test.ok('the sale page shows the test in progress with its link', (select (t -> 0 -> 'self' ->> 'status') = 'open' and (t -> 0 -> 'self' ->> 'token') = (select t from dt_tok) from (select app.sale_public((select token from app.sale where id = test.id('dt-a'))) -> 'tests' t) q));
create temp table dt_g as select app.self_test_finish((select t from dt_tok)) -> 'grade' g;
select test.ok('the self-test grade names what failed, what was skipped and what the browser could not do', (select (g ->> 'overall') = 'D' and (g #>> '{failed,0,key}') = 'speaker' and (g #>> '{skipped,0,reason}') like 'I am indoors%' and (g #>> '{not_possible,0,key}') = 'vibration'
  and exists (select 1 from jsonb_array_elements(g -> 'drivers') e where e ->> 'key' = 'battery_shot' and e ->> 'grade' = 'B') from dt_g));
select test.throws('a finished test takes no more answers', format($$select app.self_test_save(%L, '{"item": "mic", "outcome": "pass"}')$$, (select t from dt_tok)), 'closed');
select test.ok('the failed and skipped tests show on the sale page', (select (t -> 0 -> 'self' ->> 'status') = 'done' and (t -> 0 -> 'self' ->> 'token') is null and jsonb_array_length(t -> 0 -> 'self' -> 'results') = 6 from (select app.sale_public((select token from app.sale where id = test.id('dt-a'))) -> 'tests' t) q));
select test.ok('the seller gets the results by email and in the account; Intake gets an alert and an email', exists (select 1 from app.notification_outbox where code = 'device_self_test_received' and to_address = 'dtseller@example.test' and vars ->> 'failed' = '1')
  and exists (select 1 from app.seller_notice where code = 'device_self_test_received' and seller_id = test.id('dt-seller') and body like '3 passed, 1 failed, 1 skipped%')
  and exists (select 1 from app.alert where code = 'staff_self_test_done' and staff_id = test.id('staff:dt_intake')) and exists (select 1 from app.notification_outbox where code = 'staff_self_test_done'));
select test.ok('Sales sees the self-test in the activity feed', exists (select 1 from app.event where kind = 'sale.self_test' and subject_id = test.id('dt-a')::text));

-- a second sale: a finished test, then a new one started. The seller sees the new one's code; staff keep the finished results.
insert into app.sale (id, code, title, offer_cents, status, seller_id, expires_at, offered_at, contact) values (test.id('dt-d'), 'BB-DTD001', 'iPhone 13, 128GB', 30500, 'label_sent', test.id('dt-seller'), now() + interval '5 days', now(), '{"name": "Devon Example", "email": "dtseller@example.test"}');
insert into app.sale_device (id, sale_id, n, model_id, model_name, storage, quoted_condition, unit_cents) values (test.id('dt-d1'), test.id('dt-d'), 1, (select id from app.device_model where slug = 'iphone-13'), 'iPhone 13', '128GB', 'good', 30500);
create temp table dt_tok2 as select app.self_test_start(test.id('dt-d'), '{}') ->> 'token' t;
select app.self_test_save((select t from dt_tok2), '{"item": "speaker", "outcome": "pass"}'); select app.self_test_finish((select t from dt_tok2));
create temp table dt_tok3 as select app.self_test_start(test.id('dt-d'), '{}') ->> 'token' t;
select test.ok('a new test shows its own code on the sale page, and the finished one stays for staff', (select (t -> 0 -> 'self' ->> 'status') = 'open' and (t -> 0 -> 'self' ->> 'token') = (select t from dt_tok3) from (select app.sale_tests(test.id('dt-d')) t) q)
  and (select status from app.checklist_run where token = (select t from dt_tok2)) = 'done' and ((app.device_test_run(test.id('dt-d1'), 'self', array['open', 'done'])).status) = 'done');

-- ---------------------------------------------------------------- the staff device test
select test.throws('the device test waits until the device is received', $$select pg_temp.d('dt_intake', 'staff_do', 'intake_test_start', jsonb_build_object('device_id', test.id('dt-a1')))$$, 'Receive the device first');
update app.sale set status = 'received', received_at = now() where id = test.id('dt-a');
select test.throws('a new self-test cannot start once we have the phone', $$select app.seller_act((select token from app.sale where id = test.id('dt-a')), null, null, 'test_start', '{}')$$, 'moved on');
select test.throws('Sales cannot run the device test', $$select pg_temp.d('dt_sales', 'staff_do', 'intake_test_start', jsonb_build_object('device_id', test.id('dt-a1')))$$, 'Intake and administrators');
select test.throws('Finance cannot read the device test', $$select pg_temp.d('dt_fin', 'staff_read', 'intake_test_get', jsonb_build_object('device_id', test.id('dt-a1')))$$, 'Intake and administrators');
select test.throws('the grade form is closed for a phone', $$select pg_temp.d('dt_intake', 'staff_do', 'intake_grade', jsonb_build_object('device_id', test.id('dt-a1'), 'condition', 'good', 'imei', '356938035643809', 'lock_state', 'none'))$$, 'device test');
select pg_temp.d('dt_intake', 'staff_do', 'intake_test_start', jsonb_build_object('device_id', test.id('dt-a1')));
select test.ok('an iPhone gets the Activation Lock check and not the Google lock', (select bool_or(i ->> 'key' = 'id_activation_lock') and not bool_or(i ->> 'key' = 'id_frp') and count(*) > 80
  from jsonb_array_elements(pg_temp.d('dt_intake', 'staff_read', 'intake_test_get', jsonb_build_object('device_id', test.id('dt-a1'))) -> 'items') i));
select test.throws('an identity check cannot be skipped', $$select pg_temp.d('dt_intake', 'staff_do', 'intake_test_save', jsonb_build_object('device_id', test.id('dt-a1'), 'item', 'id_activation_lock', 'outcome', 'skipped', 'skip_reason', 'No time today'))$$, 'cannot be skipped');
select test.throws('any other check is skipped only with a reason', $$select pg_temp.d('dt_intake', 'staff_do', 'intake_test_save', jsonb_build_object('device_id', test.id('dt-a1'), 'item', 'btn_home', 'outcome', 'skipped'))$$, 'Say why');
select test.ok('the test IMEI is a valid one', app.imei_valid(pg_temp.imei('a')) and pg_temp.imei('a') <> pg_temp.imei('b'));
select test.throws('a wrong IMEI is refused', $$select pg_temp.d('dt_intake', 'staff_do', 'intake_test_save', jsonb_build_object('device_id', test.id('dt-a1'), 'item', 'id_imei', 'outcome', 'pass', 'value', '{"text": "123456789012345"}'::jsonb))$$, 'not valid');
select test.throws('staff answer a check, they do not pass it by', $$select pg_temp.d('dt_intake', 'staff_do', 'intake_test_save', jsonb_build_object('device_id', test.id('dt-a1'), 'item', 'fn_wifi', 'outcome', 'unsupported'))$$, 'Answer this check');
select test.throws('the test cannot finish with checks open', $$select pg_temp.d('dt_intake', 'staff_do', 'intake_test_finish', jsonb_build_object('device_id', test.id('dt-a1')))$$, 'not complete');
select pg_temp.pass_all(test.id('dt-a1'), 'a');
select test.eq('with every check answered and photographed nothing is missing', jsonb_array_length(pg_temp.d('dt_intake', 'staff_read', 'intake_test_get', jsonb_build_object('device_id', test.id('dt-a1'))) -> 'missing'), 0);
-- the seller's test said the speaker fails; staff say it works: a second test is needed
select pg_temp.d('dt_intake', 'staff_do', 'intake_test_save', jsonb_build_object('device_id', test.id('dt-a1'), 'item', 'fn_speaker', 'outcome', 'pass'));
select test.ok('a check the seller answered differently needs a second test', (select (m -> 0 ->> 'key') = 'fn_speaker' and (m -> 0 ->> 'need') like 'a second test%' from (select pg_temp.d('dt_intake', 'staff_read', 'intake_test_get', jsonb_build_object('device_id', test.id('dt-a1'))) -> 'missing' m) q));
select pg_temp.d('dt_intake', 'staff_do', 'intake_test_save', jsonb_build_object('device_id', test.id('dt-a1'), 'item', 'fn_speaker', 'outcome', 'pass', 'retested', true));
-- a deep scratch in one screen zone: its photo, with a coin for scale
select pg_temp.d('dt_intake', 'staff_do', 'intake_test_save', jsonb_build_object('device_id', test.id('dt-a1'), 'item', 'scr_ml', 'choice', 'deep'));
select test.ok('a damaged zone needs its photo', (select (m -> 0 ->> 'need') = 'a photo of the problem' from (select pg_temp.d('dt_intake', 'staff_read', 'intake_test_get', jsonb_build_object('device_id', test.id('dt-a1'))) -> 'missing' m) q));
create temp table dt_ph as select pg_temp.photo(test.id('dt-a'), test.id('dt-a1'), 'scr') id;
select pg_temp.d('dt_intake', 'staff_do', 'intake_test_save', jsonb_build_object('device_id', test.id('dt-a1'), 'item', 'scr_ml', 'choice', 'deep', 'doc_ids', jsonb_build_array((select id from dt_ph))));
select test.throws('and a ruler or coin in the photo', $$select pg_temp.d('dt_intake', 'staff_do', 'intake_test_finish', jsonb_build_object('device_id', test.id('dt-a1')))$$, 'ruler or coin');
select test.throws('a photo of another sale cannot stand as evidence', format($$select pg_temp.d('dt_intake', 'staff_do', 'intake_test_save', jsonb_build_object('device_id', test.id('dt-a1'), 'item', 'scr_ml', 'choice', 'deep', 'doc_ids', jsonb_build_array(%L)))$$, pg_temp.photo(test.id('dt-b'), null, 'y')), 'not on this sale');
select pg_temp.d('dt_intake', 'staff_do', 'intake_test_save', jsonb_build_object('device_id', test.id('dt-a1'), 'item', 'scr_ml', 'choice', 'deep', 'scale_shown', true, 'doc_ids', jsonb_build_array((select id from dt_ph))));
select test.throws('the inspection waits for the device test', $$select pg_temp.d('dt_intake', 'staff_do', 'intake_finish', jsonb_build_object('id', test.id('dt-a'), 'reason', 'Scratches'))$$, 'not graded yet');
create temp table dt_fin as select pg_temp.d('dt_intake', 'staff_do', 'intake_test_finish', jsonb_build_object('device_id', test.id('dt-a1'))) r;
select test.ok('the worst zone decides the grade, and the grade prices the device from the table', (select (r ->> 'grade') = 'C' and (r ->> 'final_unit_cents')::integer = 24500 from dt_fin)
  and (select graded_condition = 'fair' and imei = pg_temp.imei('a') and serial = 'F17ZK0AX1' and lock_state = 'none' and wiped and imei_check = 'clear' and grade_note like 'Screen, middle left: Deep scratches%' from app.sale_device where id = test.id('dt-a1')));
select test.ok('the difference from the seller''s own test is flagged', (select (r #>> '{differences,0,key}') = 'fn_speaker' from dt_fin) and exists (select 1 from app.audit_log where action = 'device_test_differs' and subject = 'BB-DTA001'));
select test.ok('Sales is told what differs', exists (select 1 from app.alert where code = 'staff_device_test_differs' and staff_id = test.id('staff:dt_sales'))
  and exists (select 1 from app.notification_outbox where code = 'staff_device_test_differs' and vars ->> 'differences' like 'Bottom speaker: the seller''s test failed, ours passed.'));
select test.ok('the price change cites the check and the photo behind it', (select (e #>> '{tests,grade}') = 'C' and (e #>> '{tests,checks,0,key}') = 'scr_ml' and (e #>> '{tests,checks,0,doc_ids,0}') = (select id::text from dt_ph) and jsonb_array_length(e -> 'missing') = 0
  from jsonb_array_elements(app.deduction_evidence(test.id('dt-a')) -> 'devices') e));
select pg_temp.d('dt_intake', 'staff_do', 'intake_finish', jsonb_build_object('id', test.id('dt-a'), 'reason', 'Deep scratches on the screen, so the grade is Fair.'));
select test.eq('the final offer goes to the seller', (select status || ' ' || final_cents from app.sale where id = test.id('dt-a')), 'final_offer_sent 24500');

-- ---------------------------------------------------------------- the seller sees the results and signs
select test.ok('the seller sees each staff result with its photo, and identity numbers only by their last digits', (select jsonb_array_length(t -> 0 -> 'staff' -> 'results') > 80
  and exists (select 1 from jsonb_array_elements(t -> 0 -> 'staff' -> 'results') x where x ->> 'key' = 'scr_ml' and x ->> 'found' like 'Deep scratches%' and jsonb_array_length(x -> 'doc_ids') = 1)
  and exists (select 1 from jsonb_array_elements(t -> 0 -> 'staff' -> 'results') x where x ->> 'key' = 'id_imei' and x ->> 'found' = 'ends ' || right(pg_temp.imei('a'), 4)) and t::text not like '%' || pg_temp.imei('a') || '%'
  from (select app.sale_public((select token from app.sale where id = test.id('dt-a'))) -> 'tests' t) q));
select test.ok('the words to sign list the price change and its cause', (select x like '%First offer: $305. Final offer: $245.%' and x like '%Screen, middle left: Deep scratches you can feel (1 photo on file)%' from (select app.sale_public((select token from app.sale where id = test.id('dt-a'))) ->> 'price_change_text' x) q));
select test.throws('the final offer is accepted only with a signature', $$select app.seller_act((select token from app.sale where id = test.id('dt-a')), null, null, 'final_accept', '{}')$$, 'full legal name');
select test.throws('and with the box ticked', $$select app.seller_act((select token from app.sale where id = test.id('dt-a')), null, null, 'final_accept', '{"name": "Devon Example"}')$$, 'Tick the box');
select app.seller_act((select token from app.sale where id = test.id('dt-a')), null, null, 'final_accept', '{"name": "Devon Example", "declares": {"seen": true}, "ip_key": "k", "ua": "test"}');
select test.ok('the signed acceptance is kept with its hash', (select status = 'final_offer_accepted' from app.sale where id = test.id('dt-a'))
  and (select sha256 = encode(sha256(convert_to(body, 'UTF8')), 'hex') and body like '%Signed electronically by Devon Example.' and final_cents = 24500 from app.deduction_acceptance where sale_id = test.id('dt-a')));
select test.ok('the seller gets the signed acceptance by email and in the account; Finance is told', exists (select 1 from app.notification_outbox where code = 'final_offer_signed' and to_address = 'dtseller@example.test' and vars ->> 'signer_name' = 'Devon Example')
  and exists (select 1 from app.seller_notice where code = 'final_offer_signed' and seller_id = test.id('dt-seller'))
  and exists (select 1 from app.alert where code = 'staff_final_offer_signed' and staff_id = test.id('staff:dt_fin')) and exists (select 1 from app.notification_outbox where code = 'staff_final_offer_signed'));
select test.throws('a signed acceptance cannot be changed', $$update app.deduction_acceptance set signer_name = 'Someone Else' where sale_id = test.id('dt-a')$$, 'cannot be changed');
select test.ok('the payout is not held for the signature once it is there', not ('The seller has not signed for the price changes' = any (app.payout_blockers(test.id('dt-a')))));
select test.ok('the dispute pack carries the cited checks and the signed acceptance', (select (x #>> '{acceptance,signer_name}') = 'Devon Example' and (x #>> '{devices,0,tests,checks,0,key}') = 'scr_ml' from (select app.deduction_evidence(test.id('dt-a')) x) q));
-- a lowered price that was accepted with no signature (data from before this release, or a changed amount) holds the payout
insert into app.sale (id, code, title, offer_cents, final_cents, status, seller_id) values (test.id('dt-old'), 'BB-DTO001', 'Old phone', 20000, 15000, 'final_offer_accepted', test.id('dt-seller'));
select test.ok('a lowered price with no signature holds the payout', 'The seller has not signed for the price changes' = any (app.payout_blockers(test.id('dt-old'))));

-- ---------------------------------------------------------------- locks, parts, carrier lock and accessories
select pg_temp.d('dt_intake', 'staff_do', 'intake_test_start', jsonb_build_object('device_id', test.id('dt-b1')));
select test.ok('an Android phone gets the Google lock check', (select bool_or(i ->> 'key' = 'id_frp') and bool_or(i ->> 'key' = 'id_samsung_lock') and not bool_or(i ->> 'key' = 'id_activation_lock')
  from jsonb_array_elements(pg_temp.d('dt_intake', 'staff_read', 'intake_test_get', jsonb_build_object('device_id', test.id('dt-b1'))) -> 'items') i));
select pg_temp.pass_all(test.id('dt-b1'), 'b');
select pg_temp.d('dt_intake', 'staff_do', 'intake_test_save', jsonb_build_object('device_id', test.id('dt-b1'), 'item', 'id_frp', 'choice', 'on', 'doc_ids', jsonb_build_array(pg_temp.photo(test.id('dt-b'), test.id('dt-b1'), 'frp'))));
create temp table dt_finb as select pg_temp.d('dt_intake', 'staff_do', 'intake_test_finish', jsonb_build_object('device_id', test.id('dt-b1'))) r;
select test.ok('a phone with the Google lock on cannot be bought', (select (r ->> 'final_unit_cents')::integer = 0 and (r #>> '{blocked,0,key}') = 'id_frp' from dt_finb) and (select lock_state = 'activation_lock' from app.sale_device where id = test.id('dt-b1')));
-- test again: the lock is off, the phone does not start, the carrier lock is on
select pg_temp.d('dt_intake', 'staff_do', 'intake_test_start', jsonb_build_object('device_id', test.id('dt-b1')));
select test.eq('a new test starts from the last answers', jsonb_array_length(pg_temp.d('dt_intake', 'staff_read', 'intake_test_get', jsonb_build_object('device_id', test.id('dt-b1'))) -> 'missing'), 0);
select pg_temp.d('dt_intake', 'staff_do', 'intake_test_save', jsonb_build_object('device_id', test.id('dt-b1'), 'item', 'id_frp', 'choice', 'off'));
select pg_temp.d('dt_intake', 'staff_do', 'intake_test_save', jsonb_build_object('device_id', test.id('dt-b1'), 'item', 'bat_swelling', 'outcome', 'fail', 'doc_ids', jsonb_build_array(pg_temp.photo(test.id('dt-b'), test.id('dt-b1'), 'swell'))));
select pg_temp.d('dt_intake', 'staff_do', 'intake_test_save', jsonb_build_object('device_id', test.id('dt-b1'), 'item', 'id_carrier', 'choice', 'locked', 'doc_ids', jsonb_build_array(pg_temp.photo(test.id('dt-b'), test.id('dt-b1'), 'car'))));
create temp table dt_finb2 as select pg_temp.d('dt_intake', 'staff_do', 'intake_test_finish', jsonb_build_object('device_id', test.id('dt-b1'))) r;
select test.ok('a swollen battery grades the phone for parts: half the Broken price, less the carrier lock', (select (r ->> 'grade') = 'P' from dt_finb2)
  and (select final_unit_cents = round(round(least(20000, (select price_cents from app.device_price p where p.model_id = d.model_id and p.storage = d.storage and p.condition = 'broken')) * app.setting_num('device_test_parts_pct', 50) / 100.0) * app.setting_num('carrier_locked_multiplier', 0.9)) and graded_condition = 'broken' from app.sale_device d where id = test.id('dt-b1')));
-- accessories promised in the offer and not in the box
select pg_temp.d('dt_intake', 'staff_do', 'intake_test_start', jsonb_build_object('device_id', test.id('dt-c1')));
select pg_temp.pass_all(test.id('dt-c1'), 'c');
select pg_temp.d('dt_intake', 'staff_do', 'intake_test_save', jsonb_build_object('device_id', test.id('dt-c1'), 'item', 'acc_box', 'choice', 'no'));
select pg_temp.d('dt_intake', 'staff_do', 'intake_test_finish', jsonb_build_object('device_id', test.id('dt-c1')));
select test.ok('a clean phone keeps its price; the missing box is its own cut', (select final_unit_cents = 30500 and accessory_cut_cents = 1000 and graded_condition = 'like-new' from app.sale_device where id = test.id('dt-c1')));
select pg_temp.d('dt_intake', 'staff_do', 'intake_finish', jsonb_build_object('id', test.id('dt-c'), 'reason', 'The box promised in the offer was not in the parcel.'));
select test.eq('the accessory bonus leaves the final offer', (select status || ' ' || final_cents from app.sale where id = test.id('dt-c')), 'final_offer_sent 30500');
select test.ok('the words to sign name the accessories', app.price_change_text((select s from app.sale s where s.id = test.id('dt-c')), 'X Y') like '%Accessories promised and not in the box: $10 less.%');
update app.setting set value = '0' where key = 'bonus_box_cents';

-- ---------------------------------------------------------------- the engine serves another category with its own template
insert into app.checklist_template (id, title, subject_kind) values ('camera_kit', 'Camera kit check-in', 'rental_item');
insert into app.checklist_item (template_id, key, stage, section, sort, label, widget, choices, photo, zone, fail_grade) values
  ('camera_kit', 'lens_cap', 'staff', 'Parts', 10, 'The lens cap is in the bag', 'confirm', '[]', 'never', null, 'B'),
  ('camera_kit', 'body_marks', 'staff', 'Body', 20, 'Body marks', 'choice', '[{"id":"none","label":"None","outcome":"pass","grade":"A"},{"id":"dent","label":"Dent","outcome":"fail","grade":"C"}]', 'on_fail', 'body', null);
insert into app.checklist_run (id, template_id, template_version, subject_kind, subject_id, stage) values (test.id('dt-kit'), 'camera_kit', 1, 'rental_item', test.id('dt-kit-item'), 'staff');
select app.checklist_result_set(test.id('dt-kit'), '{"item": "lens_cap", "outcome": "fail"}');
select app.checklist_result_set(test.id('dt-kit'), '{"item": "body_marks", "choice": "dent"}');
select test.throws('another template follows the same rules: a failed check needs its photo', $$select app.checklist_finish(test.id('dt-kit'))$$, 'photo of the problem');
select app.checklist_result_set(test.id('dt-kit'), jsonb_build_object('item', 'body_marks', 'choice', 'dent', 'doc_ids', jsonb_build_array(gen_random_uuid())));
select test.ok('and is graded by the same engine', (select (g ->> 'overall') = 'C' and (g #>> '{zones,body}') = 'C' and jsonb_array_length(g -> 'drivers') = 2 from (select app.checklist_finish(test.id('dt-kit')) g) q));
delete from app.checklist_run where id = test.id('dt-kit'); delete from app.checklist_template where id = 'camera_kit';
