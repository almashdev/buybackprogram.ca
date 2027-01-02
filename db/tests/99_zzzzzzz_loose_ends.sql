-- 0179: the name on the account, the bill of sale signed again, a new offer after a sale that ended, the whole payout path.
select test.suite('99 loose ends');
select test.mk_staff('le_sal', 'sales'); select test.mk_staff('le_int', 'intake'); select test.mk_staff('le_fin', 'finance'); select test.mk_staff('le_fin2', 'finance'); select test.mk_staff('le_adm', 'admin'); select test.mk_staff('le_adm2', 'admin');
create temp table keep as select key, value from app.setting where key in ('device_test_required', 'id_check_required', 'payout_finance_limit_cents');
update app.setting set value = 'false' where key = 'device_test_required';
update app.setting set value = 'true' where key = 'id_check_required';
update app.setting set value = '10000' where key = 'payout_finance_limit_cents';
create function pg_temp.door(p_who text, p_call text, p_name text, p jsonb default '{}') returns jsonb language sql as $$ select app.door(test.id('staff:le_' || p_who), 'aal2', p_call, p_name, p) $$;
create function pg_temp.lead(p_key text) returns uuid language sql as $$
  select (app.lead_capture(jsonb_build_object('kind', 'sell', 'name', 'Lee Example', 'email', p_key || '@loose.example.test', 'phone', '+1555010' || lpad((800 + floor(random() * 190))::integer::text, 4, '0'), 'dedupe_key', 'loose-' || p_key, 'device', '{"route":"mail"}'::jsonb,
    'quote_id', app.quote_make('{"model": "iphone-15", "storage": "128GB", "condition": "like-new"}') ->> 'quote_id')) ->> 'id')::uuid $$;
create function pg_temp.form(p_name text, p_more jsonb default '{}') returns jsonb language sql as $$
  select jsonb_build_object('name', p_name, 'address', '{"line1":"1 Example St","city":"Toronto","province":"ON","postal":"M5V 1A1"}'::jsonb, 'payout_method', 'etransfer', 'payout_detail', 'pay@loose.example.test', 'declares', '{"owner":true,"not_stolen":true,"signed_out":true,"truthful":true}'::jsonb) || p_more $$;
-- a sale that is signed and accepted
create function pg_temp.signed(p_key text, p_name text) returns uuid language plpgsql as $$
declare l uuid := pg_temp.lead(p_key); t text;
begin
  t := app.accept_now((select token from app.lead where id = l)) ->> 'token';
  perform app.seller_act(t, null, null, 'accept', pg_temp.form(p_name));
  return (select id from app.sale where token = t);
end $$;
-- a payout that is due, with the ID approved and the IMEI clear
create function pg_temp.due(p_sale uuid) returns uuid language plpgsql as $$
declare d uuid := (select id from app.sale_device where sale_id = p_sale); x uuid := (select seller_id from app.sale where id = p_sale);
begin
  perform pg_temp.door('int', 'staff_do', 'intake_receive', jsonb_build_object('code', (select code from app.sale where id = p_sale)));
  perform pg_temp.door('int', 'staff_do', 'intake_grade', jsonb_build_object('device_id', d, 'condition', 'like-new', 'serial', 'LE' || upper(left(replace(d::text, '-', ''), 8)), 'lock_state', 'none', 'wipe_method', 'factory_reset', 'note', 'Clean'));
  perform pg_temp.door('int', 'staff_do', 'imei_check_set', jsonb_build_object('device_id', d, 'result', 'clear', 'note', 'Checked on the national blacklist site'));
  perform app.document_add(jsonb_build_object('kind', 'intake_photo', 'sale_id', p_sale, 'key', 'intake/le/' || d || '.jpg', 'content_type', 'image/jpeg', 'bytes', 1000, 'sha256', 'x', 'staff_id', test.id('staff:le_int')));
  perform app.document_add(jsonb_build_object('kind', 'id_front', 'sale_id', p_sale, 'key', 'id/le/' || d || '.jpg', 'content_type', 'image/jpeg', 'bytes', 1000, 'sha256', 'y'));
  perform pg_temp.door('fin', 'staff_do', 'identity_review', jsonb_build_object('id', (select id from app.identity_check where seller_id = x and status = 'pending'), 'approve', true));
  perform pg_temp.door('int', 'staff_do', 'intake_finish', jsonb_build_object('id', p_sale));
  return (select id from app.payout where sale_id = p_sale and kind = 'payout');
end $$;

-- 1. the name on the account
select pg_temp.signed('one', 'Lee Exmaple') as s1 \gset
select seller_id as x1, token as t1, code as c1 from app.sale where id = :'s1' \gset
select pg_temp.due(:'s1') as p1 \gset
select test.eq('the sale is ready to pay', (select status from app.payout where id = :'p1') || coalesce(array_length(app.payout_blockers(:'s1'), 1), 0), 'due0');
select pg_temp.door('fin', 'staff_do', 'payout_prepare', jsonb_build_object('id', :'p1'));
select test.throws('a name needs a first and a last name', format($$select app.seller_name_save(%L, 'Lee')$$, :'x1'), 'first and last name');
select test.throws('and is not an address', format($$select app.seller_name_save(%L, 'Lee www.x.example/1')$$, :'x1'), 'first and last name');
select test.throws('an unknown account is refused', format($$select app.seller_name_save(%L, 'Lee Example')$$, test.id('le:none')), 'not found');
select test.eq('capitals and points alone change no fact', app.seller_name_save(:'x1', 'LEE EXMAPLE') ->> 'id_again', 'false');
select test.eq('so the approval and the payout stay', (select (id_verified_until is not null)::text from app.seller where id = :'x1') || (select status from app.payout where id = :'p1') || (select count(*) from app.seller_rename where seller_id = :'x1'), 'trueready0');
select test.eq('the seller corrects the name, and the ID is looked at again', app.seller_name_save(:'x1', '  Lee   Example ') ->> 'id_again', 'true');
select test.eq('the name is saved', (select name from app.seller where id = :'x1'), 'Lee Example');
select test.ok('the old name is kept, and no name is in the audit log', (select old_name = 'LEE EXMAPLE' and new_name = 'Lee Example' and id_cleared from app.seller_rename where seller_id = :'x1') and exists (select 1 from app.audit_log where action = 'seller_renamed' and subject = :'x1')
  and not exists (select 1 from app.audit_log where action = 'seller_renamed' and detail::text ilike '%exmaple%'));
select test.ok('an ID approved for the old name no longer counts and waits for Finance again', (select id_verified_until is null from app.seller where id = :'x1') and exists (select 1 from app.identity_check where seller_id = :'x1' and status = 'pending'));
select test.eq('a prepared payout starts over', (select status || coalesce(prepared_by::text, '') from app.payout where id = :'p1'), 'due');
select test.throws('and cannot be prepared before the ID is approved', format($$select pg_temp.door('fin', 'staff_do', 'payout_prepare', '{"id":"%s"}')$$, :'p1'), 'ID is not approved');
select test.ok('the seller is told, and so are Sales, Intake and Finance', exists (select 1 from app.notification_outbox where code = 'account_security_notice' and to_address = 'one@loose.example.test' and vars ->> 'what' like '%name%')
  and (select count(distinct to_address) from app.notification_outbox where code = 'staff_seller_renamed' and vars ->> 'sale_code' = :'c1' and to_address in (select email from app.staff where id in (test.id('staff:le_sal'), test.id('staff:le_int'), test.id('staff:le_fin')))) = 3);
select test.eq('staff see the earlier name on the sale', pg_temp.door('sal', 'staff_read', 'sale_get', jsonb_build_object('id', :'s1')) #>> '{renamed,old}', 'LEE EXMAPLE');
select test.ok('the check about the two names tells staff what to do', exists (select 1 from jsonb_array_elements(app.data_issues_of('sale', :'s1')) i where i ->> 'key' = 'sale_name_mismatch'));
select pg_temp.door('fin', 'staff_do', 'identity_review', jsonb_build_object('id', (select id from app.identity_check where seller_id = :'x1' and status = 'pending'), 'approve', true));

-- 2. the bill of sale, signed again
select pg_temp.door('fin', 'staff_do', 'payout_prepare', jsonb_build_object('id', :'p1'));
select pg_temp.door('adm', 'staff_do', 'payout_approve', jsonb_build_object('id', :'p1'));
select sha256 as sha1, id as a1 from app.agreement where sale_id = :'s1' \gset
select test.throws('Intake cannot ask for a new signature', format($$select pg_temp.door('int', 'staff_do', 'sale_sign_again', '{"id":"%s","reason":"The name is wrong"}')$$, :'s1'), 'Sales, Finance and Admin');
select test.throws('a reason is required', format($$select pg_temp.door('sal', 'staff_do', 'sale_sign_again', '{"id":"%s","reason":" "}')$$, :'s1'), 'what is wrong');
select test.throws('a signed copy is not deleted by hand', format($$delete from app.agreement where sale_id = %L$$, :'s1'), 'is kept');
select pg_temp.door('sal', 'staff_do', 'sale_sign_again', jsonb_build_object('id', :'s1', 'reason', 'The last name on the copy is misspelled'));
select test.ok('the old copy is kept as it was signed, with the reason', (select sha256 = :'sha1' and signer_name = 'Lee Exmaple' and sha256 = encode(sha256(convert_to(body, 'UTF8')), 'hex') and asked_by = test.id('staff:le_sal') and reason like 'The last name%' from app.agreement_replaced where id = :'a1'));
select test.throws('it cannot be changed', format($$update app.agreement_replaced set signer_name = 'X Y' where id = %L$$, :'a1'), 'cannot be changed');
select test.throws('nor removed', format($$delete from app.agreement_replaced where id = %L$$, :'a1'), 'is kept');
select test.ok('the seller gets the link by email, with the reason', (select vars ->> 'reason' like 'The last name%' and vars ->> 'sale_id' = :'s1' from app.notification_outbox where code = 'bill_of_sale_ready' and to_address = 'one@loose.example.test'));
select test.throws('asked again at once, it does not send twice', format($$select pg_temp.door('fin', 'staff_do', 'sale_sign_again', '{"id":"%s"}')$$, :'s1'), 'ten minutes');
select test.eq('the approved payout starts over', (select status || coalesce(approved_by::text, '') || coalesce(prepared_by::text, '') from app.payout where id = :'p1'), 'due');
select test.throws('and waits for the signature', format($$select pg_temp.door('fin', 'staff_do', 'payout_prepare', '{"id":"%s"}')$$, :'p1'), 'bill of sale is not signed');
update app.payout set status = 'approved', prepared_by = test.id('staff:le_fin'), approved_by = test.id('staff:le_adm') where id = :'p1';
select test.throws('also when a payout is approved already', format($$select pg_temp.door('fin', 'staff_do', 'payout_send', '{"id":"%s","reference":"CA1234"}')$$, :'p1'), 'bill of sale is not signed');
update app.payout set status = 'due', prepared_by = null, approved_by = null where id = :'p1';
select test.ok('the seller and staff both see what is waited for', app.seller_sale(:'x1', :'s1') #>> '{sign_again,reason}' like 'The last name%' and app.seller_sale(:'x1', :'s1') #>> '{sign_again,bill_text}' like '%replaces the one signed by Lee Exmaple%'
  and pg_temp.door('fin', 'staff_read', 'sale_get', jsonb_build_object('id', :'s1')) #>> '{sign_again,by}' is not null);
-- nobody signs: two reminders by day, then a To do for Sales
select (date_trunc('day', now() at time zone 'America/Toronto') + interval '11 hours') at time zone 'America/Toronto' as noon \gset
create function pg_temp.asked_again(p_sale text) returns bigint language sql as $$ select count(*) from app.notification_outbox where code = 'bill_of_sale_ready' and vars ->> 'sale_id' = p_sale $$;
select app.sign_again_tick(:'noon'::timestamptz + interval '2 days');
select test.eq('no reminder in the first days', pg_temp.asked_again(:'s1'), 1);
select app.sign_again_tick(:'noon'::timestamptz + interval '4 days' + interval '11 hours');
select test.eq('none at night', pg_temp.asked_again(:'s1'), 1);
select app.sign_again_tick(:'noon'::timestamptz + interval '4 days'), app.sign_again_tick(:'noon'::timestamptz + interval '4 days' + interval '1 hour');
select test.eq('one after three days, once', pg_temp.asked_again(:'s1'), 2);
select app.intake_followups(:'noon'::timestamptz + interval '8 days'); select app.sign_again_tick(:'noon'::timestamptz + interval '9 days');
select test.eq('one more after seven, from the minute job', pg_temp.asked_again(:'s1') || ' ' || (select count(*) from app.todo where source = 'sale_sign_again:' || :'s1'), '3 0');
select app.sign_again_tick(:'noon'::timestamptz + interval '11 days'), app.sign_again_tick(:'noon'::timestamptz + interval '12 days');
select test.eq('then a person calls: one To do, no email', pg_temp.asked_again(:'s1') || ' ' || (select count(*) || ' ' || min(role) from app.todo where source = 'sale_sign_again:' || :'s1' and done_at is null), '3 1 sales');
select test.throws('the private link alone does not sign', format($$select app.seller_act(%L, null, null, 'sign_again', pg_temp.form('Lee Example'))$$, :'t1'), 'Sign in to your account');
select test.throws('nor does the first form', format($$select app.seller_act(%L, null, null, 'accept', pg_temp.form('Lee Example'))$$, :'t1'), '%');
select test.throws('another seller cannot sign', format($$select app.seller_act(null, %L, %L, 'sign_again', pg_temp.form('Lee Example'))$$, (select id from app.seller where id <> :'x1' and deleted_at is null limit 1), :'s1'), 'not found');
select test.throws('who signs is the seller on the account', format($$select app.seller_act(null, %L, %L, 'sign_again', pg_temp.form('Lee Exmaple'))$$, :'x1', :'s1'), 'name on your account');
select test.throws('every declaration is needed', format($$select app.seller_act(null, %L, %L, 'sign_again', pg_temp.form('Lee Example', '{"declares": {"owner": true}}'))$$, :'x1', :'s1'), 'four declarations');
select test.throws('and an address', format($$select app.seller_act(null, %L, %L, 'sign_again', pg_temp.form('Lee Example', '{"address": {}}'))$$, :'x1', :'s1'), 'postal code');
select app.seller_act(null, :'x1', :'s1', 'sign_again', pg_temp.form('lee example', '{"payout_method": "cheque", "payout_detail": "x"}'));
select test.ok('the new copy is signed, says what it replaces and has its fingerprint', (select signer_name = 'lee example' and body like '%replaces the one signed by Lee Exmaple%' and sha256 = encode(sha256(convert_to(body, 'UTF8')), 'hex') and body not like '%{{%' and signer_email = 'one@loose.example.test' from app.agreement where sale_id = :'s1'));
select app.sign_again_tick();
select test.ok('signed: the To do closes', not exists (select 1 from app.todo where source = 'sale_sign_again:' || :'s1' and done_at is null));
select test.eq('the way to be paid did not move', (select payout_method || ' ' || payout_detail from app.seller where id = :'x1'), 'etransfer pay@loose.example.test');
select test.throws('it is signed once', format($$select app.seller_act(null, %L, %L, 'sign_again', pg_temp.form('Lee Example'))$$, :'x1', :'s1'), 'Nothing waits');
select test.ok('the seller gets the copy and staff are told', exists (select 1 from app.notification_outbox where code = 'bill_of_sale_signed' and dedupe_key like 'bos-signed-again:%' and to_address = 'one@loose.example.test') and exists (select 1 from app.notification_outbox where code = 'staff_bill_signed_again' and vars ->> 'sale_code' = :'c1'));
select test.ok('both pages list the earlier copy, and it can be read for this sale only', app.seller_sale(:'x1', :'s1') #>> '{replaced,0,id}' = :'a1' and app.agreement_old_copy(:'s1', :'a1') ->> 'sha256' = :'sha1' and app.agreement_old_copy(test.id('le:none'), :'a1') is null);
select test.ok('the check is settled', not exists (select 1 from jsonb_array_elements(app.data_issues_of('sale', :'s1')) i where i ->> 'key' = 'sale_name_mismatch'));

-- 3. the whole payout path, with each money rule
select pg_temp.door('fin', 'staff_do', 'payout_prepare', jsonb_build_object('id', :'p1'));
select test.throws('not sent before the approval', format($$select pg_temp.door('fin', 'staff_do', 'payout_send', '{"id":"%s","reference":"CA1234"}')$$, :'p1'), 'waits for an Admin');
select test.throws('Finance does not approve', format($$select pg_temp.door('fin2', 'staff_do', 'payout_approve', '{"id":"%s"}')$$, :'p1'), 'needs an Admin');
select app.local_admin_used(true, 'le') as la \gset
select test.throws('the local admin sign-in approves no payout', format($$select app.door(%L, 'aal2', 'staff_do', 'payout_approve', '{"id":"%s"}')$$, :'la', :'p1'), 'does not move money');
select test.throws('and no ' || n, format($$select app.door(%L, 'aal2', %L, %L, '{}')$$, :'la', c, n), 'does not move money')
  from (values ('admin_do', 'payout_correct'), ('admin_do', 'payout_bank_verify'), ('admin_do', 'payout_switch'), ('staff_do', 'invoice_send'), ('staff_do', 'invoice_pay'), ('staff_do', 'expense_add'), ('staff_do', 'ledger_entry'), ('admin_do', 'partner_pay')) x(c, n);
select pg_temp.door('adm2', 'staff_do', 'payout_approve', jsonb_build_object('id', :'p1'));
select test.throws('and sends none', format($$select app.door(%L, 'aal2', 'staff_do', 'payout_send', '{"id":"%s","reference":"CA1234LE"}')$$, :'la', :'p1'), 'does not move money');
select pg_temp.door('fin', 'staff_do', 'payout_send', jsonb_build_object('id', :'p1', 'reference', 'CA1234LE'));
select test.ok('sent: the sale is paid out and the seller is told', (select status = 'paid_out' and paid_at is not null from app.sale where id = :'s1') and exists (select 1 from app.notification_outbox where code = 'payout_sent' and to_address = 'one@loose.example.test'));
select test.throws('it is sent once', format($$select pg_temp.door('fin', 'staff_do', 'payout_send', '{"id":"%s","reference":"CA1234LE"}')$$, :'p1'), 'Prepare this payout first');
select test.throws('a paid sale is not signed again', format($$select pg_temp.door('sal', 'staff_do', 'sale_sign_again', '{"id":"%s","reason":"The name is wrong"}')$$, :'s1'), 'until the sale is paid out');
select app.seller_name_save(:'x1', 'Lee Other');
select test.eq('a later name leaves the sent payout alone', (select status from app.payout where id = :'p1'), 'sent');

-- 4. a new offer after a sale that ended
select pg_temp.lead('two') as l2 \gset
select pg_temp.door('sal', 'staff_do', 'offer_create', jsonb_build_object('lead_id', :'l2')) ->> 'id' as o1 \gset
select pg_temp.door('sal', 'staff_do', 'offer_send', jsonb_build_object('id', :'o1'));
select test.throws('one open offer at a time', format($$select pg_temp.door('sal', 'staff_do', 'offer_create', '{"lead_id":"%s"}')$$, :'l2'), 'already has its offer');
update app.sale set created_at = now() - interval '2 days' where id = :'o1';
update app.sale set status = 'cancelled', cancelled_reason = 'Kept the phone' where id = :'o1';
update app.lead set status = 'lost', outcome_reason = 'kept_device', closed_at = now() where id = :'l2';
select pg_temp.door('sal', 'staff_do', 'offer_create', jsonb_build_object('lead_id', :'l2')) ->> 'id' as o2 \gset
select test.eq('a cancelled sale makes room for a new offer, and stays', (select count(*) || ' ' || count(*) filter (where status = 'cancelled') from app.sale where lead_id = :'l2'), '2 1');
select test.ok('the lead is open again and its history says why', (select status not in ('won', 'lost') and closed_at is null from app.lead where id = :'l2') and exists (select 1 from app.lead_note where lead_id = :'l2' and body like '%stays here: cancelled%'));
select test.eq('the lead shows both, newest first', (select string_agg(x ->> 'id', ' ' order by n) from jsonb_array_elements(pg_temp.door('sal', 'staff_read', 'lead_person', jsonb_build_object('id', :'l2')) -> 'sales') with ordinality q (x, n) where (x ->> 'lead')::boolean), :'o2' || ' ' || :'o1');
select test.eq('each sale names the other', pg_temp.door('sal', 'staff_read', 'sale_get', jsonb_build_object('id', :'o1')) #>> '{same_request,0,newer}', 'true');
select test.throws('the database holds one open sale too', format($$update app.sale set status = 'draft' where id = %L$$, :'o1'), '%');
select pg_temp.door('sal', 'staff_do', 'offer_send', jsonb_build_object('id', :'o2'));
select test.eq('the request page opens the new one', (select app.my_request(token) ->> 'sale_token' from app.lead where id = :'l2'), (select token from app.sale where id = :'o2'));
update app.sale set status = 'expired' where id = :'o2';
update app.sale set created_at = now() - interval '1 day' where id = :'o2';
select pg_temp.door('sal', 'staff_do', 'offer_create', jsonb_build_object('lead_id', :'l2')) ->> 'id' as o3 \gset
select test.throws('an expired offer is not opened beside a newer one', format($$select pg_temp.door('sal', 'staff_do', 'offer_send', '{"id":"%s"}')$$, :'o2'), 'newer offer');
select test.eq('the request now has three sales, one of them open', (select count(*) || ' ' || count(*) filter (where not app.sale_over(status)) from app.sale where lead_id = :'l2'), '3 1');
select pg_temp.signed('three', 'Tia Example') as s3 \gset
select test.throws('a sale that goes on makes no room', format($$select pg_temp.door('sal', 'staff_do', 'offer_create', '{"lead_id":"%s"}')$$, (select lead_id from app.sale where id = :'s3')), 'already has its offer');

-- 5. a failed job stays visible
select app.heal_tick_report('[{"name": "le_daily", "ok": false, "error": "timeout"}, {"name": "le_gone", "ok": false, "error": "timeout"}]', now() - interval '5 hours');
select test.ok('a job that failed hours ago is still a problem', exists (select 1 from jsonb_array_elements(to_jsonb(array(select to_jsonb(x) from app.heal_signals(now()) x))) j where j::text like '%le_daily%'));
select app.heal_tick_report('[{"plan": ["le_daily"]}]');
select test.ok('a job that left the plan is forgotten, one in the plan is not', not exists (select 1 from app.heal_tick_run where job = 'le_gone') and exists (select 1 from app.heal_tick_run where job = 'le_daily' and not ok));
select app.heal_tick_report('[{"plan": ["le_daily"]}, {"name": "le_daily", "ok": true}]');
select test.ok('its next good run ends it', not exists (select 1 from jsonb_array_elements(to_jsonb(array(select to_jsonb(x) from app.heal_signals(now()) x))) j where j::text like '%le_daily%'));
delete from app.heal_tick_run where job = 'le_daily';
update app.setting s set value = k.value from keep k where s.key = k.key;
