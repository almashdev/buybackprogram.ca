-- 0126: the one thing to fix on an ID, Good to go or Not yet, missing records chased
select test.suite('intake ready');
update app.setting set value = 'false' where key = 'device_test_required';
select test.mk_staff('ir_fin', 'finance'); select test.mk_staff('ir_int', 'intake'); select test.mk_staff('ir_sales', 'sales'); select test.mk_staff('ir_admin', 'admin');
create function pg_temp.ird(p_who text, p_call text, p_name text, p jsonb default '{}') returns jsonb language sql as $$ select app.door(test.id('staff:' || p_who), 'aal2', p_call, p_name, p) $$;
create function pg_temp.irdoc(p_sale uuid, p_kind text) returns jsonb language sql as $$ select app.document_add(jsonb_build_object('kind', p_kind, 'sale_id', p_sale, 'key', case when p_kind like 'id%' then 'id' else 'intake' end || '/2026/12/' || gen_random_uuid() || '.jpg', 'content_type', 'image/jpeg', 'bytes', 1000, 'sha256', md5(random()::text))
  || case when p_kind = 'intake_photo' then jsonb_build_object('staff_id', test.id('staff:ir_int')) else '{}' end) $$;
create function pg_temp.irline(p_sale uuid, p_key text) returns jsonb language sql as $$ select l from app.sale s, jsonb_array_elements(app.sale_ready(s) -> 'lines') l where s.id = p_sale and l ->> 'key' = p_key $$;
create function pg_temp.irgood(p_sale uuid) returns boolean language sql as $$ select (app.sale_ready(s) ->> 'good')::boolean from app.sale s where s.id = p_sale $$;
create temp table irl as select (app.lead_capture(jsonb_build_object('kind', 'sell', 'name', 'Robin Ready', 'email', 'ready@example.test', 'phone', '+15550100911', 'dedupe_key', 'ir1', 'device', '{"route":"mail"}'::jsonb,
  'quote_id', app.quote_make('{"model":"iphone-15","storage":"128GB","condition":"like-new"}') ->> 'quote_id')) ->> 'id')::uuid id;
create temp table irt as select app.accept_now((select token from app.lead where id = (select id from irl))) ->> 'token' t;
create temp table irs as select id, code, token, seller_id from app.sale where token = (select t from irt);
select app.seller_act((select t from irt), null, null, 'accept', '{"name":"Robin Ready","address":{"line1":"1 Example St","city":"Toronto","province":"ON","postal":"M5V 1A1"},"payout_method":"etransfer","payout_detail":"ready@example.test","declares":{"owner":true,"not_stolen":true,"signed_out":true,"truthful":true}}');
update irs set seller_id = (select seller_id from app.sale where id = irs.id);

-- before it is here
select test.ok('before arrival: signed is done, the label is what is missing', not pg_temp.irgood((select id from irs)) and (pg_temp.irline((select id from irs), 'signed') ->> 'done')::boolean and not (pg_temp.irline((select id from irs), 'way') ->> 'done')::boolean);
select pg_temp.ird('ir_int', 'staff_do', 'label_set', jsonb_build_object('id', (select id from irs), 'tracking', '1234 5678 9012 9999'));
select test.ok('with the label out it is good to go; the ID photo is only worth doing', pg_temp.irgood((select id from irs)) and (pg_temp.irline((select id from irs), 'id') ->> 'optional')::boolean);
select test.ok('the Intake board carries it for each sale', (select (r #>> '{ready,good}')::boolean from jsonb_array_elements(pg_temp.ird('ir_int', 'staff_read', 'intake_queue') -> 'coming') r where r ->> 'id' = (select id::text from irs)));

-- on the bench
select pg_temp.ird('ir_int', 'staff_do', 'intake_receive', jsonb_build_object('id', (select id from irs)));
select test.ok('on the bench: the test and the photos are missing', (select app.sale_ready_short(s) from app.sale s where s.id = (select id from irs)) = '{"good":false,"missing":["Device tested and graded","Inspection photos"]}');
create temp table n0 as select (date_trunc('day', now() at time zone 'America/Toronto') + interval '1 day 10 hours') at time zone 'America/Toronto' as t;
update app.sale set received_at = (select t from n0) - interval '3 hours' where id = (select id from irs);
select test.ok('nothing is chased inside the hours of the setting', app.records_missing((select s from app.sale s where s.id = (select id from irs)), (select t from n0)) is null);
update app.sale set received_at = (select t from n0) - interval '5 hours' where id = (select id from irs);
select test.eq('after them the test and the photos are named', app.records_missing((select s from app.sale s where s.id = (select id from irs)), (select t from n0)), 'the device test, the inspection photos');
select app.intake_followups((select t from n0) - interval '9 hours');
select test.eq('at night nobody is told', (select count(*) from app.alert where code = 'staff_intake_records' and url like '%' || (select id from irs)), 0::bigint);
select app.intake_followups((select t from n0)); select app.intake_followups((select t from n0) + interval '30 minutes'); select app.intake_followups((select t from n0) + interval '6 hours');
select test.ok('the person who received it hears once that day, by alert and email, and nobody else', (select count(*) = 1 and bool_and(staff_id = test.id('staff:ir_int')) from app.alert where code = 'staff_intake_records' and url like '%' || (select id from irs))
  and (select count(*) = 1 and bool_and(to_address = (select email from app.staff where id = test.id('staff:ir_int'))) from app.notification_outbox where code = 'staff_intake_records' and vars ->> 'sale_id' = (select id::text from irs)));
select app.intake_followups((select t from n0) + interval '1 day');
select test.eq('and once the next day', (select count(*) from app.alert where code = 'staff_intake_records' and staff_id = test.id('staff:ir_int') and url like '%' || (select id from irs)), 2::bigint);
select app.intake_followups((select t from n0) + interval '2 days');
select test.ok('on the third day the Admins hear, not the person again', exists (select 1 from app.alert where code = 'staff_intake_records' and staff_id = test.id('staff:ir_admin') and url like '%' || (select id from irs)) and (select count(*) = 2 from app.alert where code = 'staff_intake_records' and staff_id = test.id('staff:ir_int') and url like '%' || (select id from irs)));
select test.ok('the bench To do is enough while the device waits', not exists (select 1 from app.todo where source = 'sale_records:' || (select id from irs)));

-- the list agrees with the step
select pg_temp.ird('ir_int', 'staff_do', 'intake_grade', jsonb_build_object('device_id', (select id from app.sale_device where sale_id = (select id from irs)), 'condition', 'like-new', 'serial', 'irserial0001', 'lock_state', 'none'));
select test.ok('graded, not yet: the photos', not pg_temp.irgood((select id from irs)) and pg_temp.irline((select id from irs), 'photo') ->> 'href' = '#photos');
select test.throws('and the step says the same', format($$select pg_temp.ird('ir_int', 'staff_do', 'intake_finish', '{"id":"%s"}')$$, (select id from irs)), 'inspection photo');
select pg_temp.irdoc((select id from irs), 'intake_photo');
select test.ok('good to go; the IMEI check and the erased record are worth doing', pg_temp.irgood((select id from irs)) and not (pg_temp.irline((select id from irs), 'imei') ->> 'done')::boolean and not (pg_temp.irline((select id from irs), 'wipe') ->> 'done')::boolean);
select test.lives('and the step goes through', format($$select pg_temp.ird('ir_int', 'staff_do', 'intake_finish', '{"id":"%s"}')$$, (select id from irs)));

-- before the payout
select test.ok('the payout waits for the ID and the IMEI check, as its own rule says', (select array_agg(l ->> 'key') from app.sale s, jsonb_array_elements(app.sale_ready(s) -> 'lines') l where s.id = (select id from irs) and not (l ->> 'done')::boolean) = array['id', 'imei'] and cardinality(app.payout_blockers((select id from irs))) = 2);
select app.intake_followups((select t from n0) + interval '3 days');
select test.ok('after the inspection the missing records are one To do for the person who did it', (select assignee = test.id('staff:ir_int') and role = 'intake' and detail = 'Missing: the IMEI check, how it was erased.' from app.todo where source = 'sale_records:' || (select id from irs) and done_at is null));
select pg_temp.ird('ir_int', 'staff_do', 'imei_check_set', jsonb_build_object('device_id', (select id from app.sale_device where sale_id = (select id from irs)), 'result', 'clear', 'note', 'Checked on the national list'));
update app.sale_device set wipe_method = 'factory_reset', wiped = true, wiped_at = now() where sale_id = (select id from irs);
select app.intake_followups((select t from n0) + interval '3 days 1 hour');
select test.ok('with everything there the To do closes and the chase is over', not exists (select 1 from app.todo where source = 'sale_records:' || (select id from irs) and done_at is null) and not exists (select 1 from app.record_chase where sale_id = (select id from irs)));

-- the ID: one thing to fix
select pg_temp.irdoc((select id from irs), 'id_front');
select test.throws('a refusal needs its reason', format($$select pg_temp.ird('ir_fin', 'staff_do', 'identity_review', '{"id":"%s","approve":false}')$$, (select id from app.identity_check where sale_id = (select id from irs) and status = 'pending')), 'what the seller must fix');
select test.throws('an unknown fix is refused', format($$select pg_temp.ird('ir_fin', 'staff_do', 'identity_review', '{"id":"%s","approve":false,"fix":"ugly"}')$$, (select id from app.identity_check where sale_id = (select id from irs) and status = 'pending')), 'from the list');
select pg_temp.ird('ir_fin', 'staff_do', 'identity_review', jsonb_build_object('id', (select id from app.identity_check where sale_id = (select id from irs) and status = 'pending'), 'approve', false, 'fix', 'back_missing', 'reason', 'Thank you.'));
select test.ok('the seller reads the exact fix and is asked for the back', (select v ->> 'identity' = 'rejected' and v ->> 'identity_reason' like 'The front is fine.%Thank you.' and v ->> 'identity_side' = 'back' from (select app.sale_public((select t from irt)) v) x)
  and exists (select 1 from app.notification_outbox where code = 'seller_identity_rejected' and to_address = 'ready@example.test' and vars ->> 'reason' like 'The front is fine.%' and vars ->> 'sale_token' <> ''));
update app.identity_check set reviewed_at = (select t from n0) - interval '25 hours' where sale_id = (select id from irs);
select app.intake_followups((select t from n0)); select app.intake_followups((select t from n0) + interval '1 hour');
select test.eq('one reminder after a day', (select count(*) from app.notification_outbox where code = 'seller_identity_rejected' and to_address = 'ready@example.test'), 2::bigint);
select app.intake_followups((select t from n0) + interval '3 days'); select app.intake_followups((select t from n0) + interval '5 days');
select test.eq('one more after three, and no third', (select count(*) from app.notification_outbox where code = 'seller_identity_rejected' and to_address = 'ready@example.test'), 3::bigint);
-- a late first run: one reminder, not two in the same hour, and its link is the sale that still waits (the earlier reminders go first: their keys would hide a second one)
delete from app.notification_outbox where dedupe_key like 'id-again:%' and to_address = 'ready@example.test';
update app.identity_check set reminded = 0, reminded_at = null, sale_id = null where seller_id = (select seller_id from irs) and status = 'rejected';
select app.intake_followups((select t from n0) + interval '20 days'); select app.intake_followups((select t from n0) + interval '20 days 30 minutes');
select test.eq('a late first run reminds once', (select count(*) || ' ' || bool_and(vars ->> 'sale_id' = (select id::text from irs)) from app.notification_outbox where code = 'seller_identity_rejected' and to_address = 'ready@example.test'), '2 true');
update app.identity_check set sale_id = (select id from irs) where seller_id = (select seller_id from irs) and status = 'rejected';
select test.ok('a sale from before the rule is not chased', app.records_missing((select jsonb_populate_record(s, '{"status": "paid_out", "received_at": "2026-12-20 15:00Z"}') from app.sale s where s.id = (select id from irs)), '2026-12-26 15:00Z') is null);
create temp table idmail as select count(*) n from app.notification_outbox where code = 'staff_identity_review' and to_address = (select email from app.staff where id = test.id('staff:ir_fin'));
select pg_temp.irdoc((select id from irs), 'id_back');
select test.ok('the back opens the check again by itself, with both sides and what was asked', (select jsonb_array_length(r -> 'docs') = 2 and r ->> 'asked' like 'The front is fine.%' and jsonb_array_length(r -> 'fixes') = 7 from jsonb_array_elements(pg_temp.ird('ir_fin', 'staff_read', 'identity_queue')) r where r ->> 'status' = 'pending' and r ->> 'sale_id' = (select id::text from irs)));
select test.ok('and Finance hears of it the same day', (select count(*) from app.notification_outbox where code = 'staff_identity_review' and to_address = (select email from app.staff where id = test.id('staff:ir_fin'))) = (select n + 1 from idmail));
select test.ok('pictures that wait for a review are not on their way out', not exists (select 1 from app.document where seller_id = (select seller_id from irs) and kind = 'id_front' and purge_after is not null));
select pg_temp.irdoc((select id from irs), 'id_front');
select test.ok('a newer front takes the place of the old one in the review', (select jsonb_array_length(r -> 'docs') = 2 from jsonb_array_elements(pg_temp.ird('ir_fin', 'staff_read', 'identity_queue')) r where r ->> 'status' = 'pending' and r ->> 'sale_id' = (select id::text from irs)));
select pg_temp.ird('ir_fin', 'staff_do', 'identity_review', jsonb_build_object('id', (select id from app.identity_check where sale_id = (select id from irs) and status = 'pending'), 'approve', true));
select test.ok('approved: the payout is good to go, Finance hears it, and nothing was sent', pg_temp.irgood((select id from irs)) and exists (select 1 from app.alert where staff_id = test.id('staff:ir_fin') and title like 'The ID is approved, ready to pay:%') and (select status = 'due' from app.payout where sale_id = (select id from irs)));
update app.seller set id_verified_until = now() - interval '1 day' where id = (select seller_id from irs);
select test.ok('an approval that ran out asks the seller again', (app.sale_public((select t from irt)) ->> 'identity') = 'none' and (app.seller_home((select seller_id from irs)) ->> 'identity') = 'none' and (pg_temp.ird('ir_fin', 'staff_read', 'sale_get', jsonb_build_object('id', (select id from irs))) ->> 'identity') = 'none');
update app.setting set value = 'true' where key = 'device_test_required';
