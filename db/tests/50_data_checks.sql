-- 0088 REQ-029: the data check registry. Each check shows for a test seller and sale, the person's account reads the same
-- list, staff answer warnings and remind once a day; a blocking check cannot be put off.
select test.suite('50 data checks');
insert into app.staff (id, email, name, role) values (test.id('staff:dc_adm'), 'dc-adm@example.test', 'Ada Admin', 'admin'), (test.id('staff:dc_int'), 'dc-int@example.test', 'Ira Intake', 'intake'),
  (test.id('staff:dc_sal'), 'dc-sal@example.test', 'Sam Sales', 'sales') on conflict (id) do nothing;
insert into app.seller (id, email, name, phone, address, payout_method) values
  (test.id('dc:seller'), 'dc-seller@example.test', 'Robin', '+1 555 0100', '{"line1":"1 Test Street","city":"Toronto","province":"ON","postal":"V5K 0A1"}', null),
  (test.id('dc:good'), 'dc-good@example.test', 'Pat Lee', '+1 416 555 0123', '{"line1":"2 Test Street","city":"Toronto","province":"ON","postal":"M5V 2T6"}', 'etransfer');
update app.seller set payout_detail = 'dc-good@example.test' where id = test.id('dc:good');
insert into app.sale (id, code, title, offer_cents, status, seller_id) values (test.id('dc:sale'), 'BB-DCHK01', 'iPhone 13', 30000, 'accepted', test.id('dc:seller')),
  (test.id('dc:sale2'), 'BB-DCHK02', 'iPhone 12', 20000, 'accepted', test.id('dc:good'));
insert into app.agreement (sale_id, template_version, body, sha256, signer_name, declarations) values (test.id('dc:sale2'), 1, 'Test bill', repeat('a', 64), 'Kim Other', '{}');

select test.eq('every check in the registry has its function', (select count(*) from app.data_check_unwired()), 0::bigint);
select test.ok('every check is wired for a test seller or sale', (select count(*) from app.data_check) = 7);
select test.eq('the seller sees the name, phone, postal code and payout checks',
  (select string_agg(i ->> 'key', ',' order by i ->> 'key') from jsonb_array_elements(app.data_issues_of('seller', test.id('dc:seller'))) i), 'seller_name,seller_payout,seller_phone,seller_postal');
select test.eq('a sale accepted without the bill of sale is blocking', (select i ->> 'severity' from jsonb_array_elements(app.data_issues_of('sale', test.id('dc:sale'))) i where i ->> 'key' = 'sale_agreement'), 'blocking');
select test.eq('a bill signed in another name is a warning', (select string_agg(i ->> 'key', ',') from jsonb_array_elements(app.data_issues_of('sale', test.id('dc:sale2'))) i), 'sale_name_mismatch');
select test.ok('no message that is emailed to the seller speaks about the seller', not exists (select 1 from unnest(array[test.id('dc:sale'), test.id('dc:sale2')]) s, jsonb_array_elements(app.data_issues_of('sale', s)) i where i ->> 'message' ilike '%the seller%'));
select test.eq('a seller with good details has nothing open', jsonb_array_length(app.data_issues_of('seller', test.id('dc:good'))), 0);
insert into app.payout_bank (party_id, account_holder, institution_no, transit_no, account_no, account_last4) values (test.id('dc:good'), 'Other Company', '001', '12345', 'enc', '1234');
update app.seller set payout_method = 'bank' where id = test.id('dc:good');
select test.eq('a bank account in another name is a warning', (select string_agg(i ->> 'key', ',') from jsonb_array_elements(app.data_issues_of('seller', test.id('dc:good'))) i), 'seller_payout_name');
select test.ok('the account page reads the seller and the sale issues', (select count(*) from jsonb_array_elements(app.seller_home(test.id('dc:seller')) -> 'data_checks')) = 5);
select test.ok('the staff sale page reads the same list', (select count(*) from jsonb_array_elements(app.door(test.id('staff:dc_int'), 'aal2', 'staff_read', 'sale_get', jsonb_build_object('id', test.id('dc:sale'))) -> 'data_checks')) = 5);
select test.ok('the staff list shows the seller and the sale', app.door(test.id('staff:dc_adm'), 'aal2', 'staff_read', 'data_checks', '{}') @> jsonb_build_object('sellers', jsonb_build_array(jsonb_build_object('id', test.id('dc:seller'))), 'sales', jsonb_build_array(jsonb_build_object('id', test.id('dc:sale')))));

select test.throws('a blocking check cannot be put off', format($$select app.door(%L, 'aal2', 'staff_do', 'data_check_answer', jsonb_build_object('key', 'sale_agreement', 'subject_id', %L, 'answer', 'later'))$$, test.id('staff:dc_adm'), test.id('dc:sale')), '%has to be fixed%');
select test.throws('It is correct needs a reason', format($$select app.door(%L, 'aal2', 'staff_do', 'data_check_answer', jsonb_build_object('key', 'seller_phone', 'subject_id', %L, 'answer', 'correct'))$$, test.id('staff:dc_adm'), test.id('dc:seller')), '%Say why%');
select app.door(test.id('staff:dc_adm'), 'aal2', 'staff_do', 'data_check_answer', jsonb_build_object('key', 'seller_phone', 'subject_id', test.id('dc:seller'), 'answer', 'correct', 'reason', 'A test number confirmed by phone'));
-- 0089: Intake reads the checks but does not answer them or email the seller
select test.throws('Intake cannot answer a check', format($$select app.door(%L, 'aal2', 'staff_do', 'data_check_answer', jsonb_build_object('key', 'seller_name', 'subject_id', %L, 'answer', 'later'))$$, test.id('staff:dc_int'), test.id('dc:seller')), '%Sales, Finance and Admin%');
select test.throws('Intake cannot email the seller', format($$select app.door(%L, 'aal2', 'staff_do', 'data_check_remind', jsonb_build_object('id', %L, 'subject', 'seller'))$$, test.id('staff:dc_int'), test.id('dc:seller')), '%Sales, Finance and Admin%');
select app.door(test.id('staff:dc_sal'), 'aal2', 'staff_do', 'data_check_answer', jsonb_build_object('key', 'seller_name', 'subject_id', test.id('dc:seller'), 'answer', 'later'));
select test.eq('a warning marked correct or put off leaves the list, also in the seller account', (select string_agg(i ->> 'key', ',' order by i ->> 'key') from jsonb_array_elements(app.seller_home(test.id('dc:seller')) -> 'data_checks') i), 'sale_agreement,seller_payout,seller_postal');
update app.seller set phone = '+1 555 0199' where id = test.id('dc:seller');
select test.ok('a changed value opens the check again', exists (select 1 from jsonb_array_elements(app.data_issues_of('seller', test.id('dc:seller'))) i where i ->> 'key' = 'seller_phone'));

select app.door(test.id('staff:dc_adm'), 'aal2', 'staff_do', 'data_check_remind', jsonb_build_object('id', test.id('dc:seller'), 'subject', 'seller'));
select test.ok('the reminder emails the seller what to fix', exists (select 1 from app.notification_outbox where code = 'seller_data_check' and to_address = 'dc-seller@example.test' and vars ->> 'check_items' like '%postal code%'));
select test.ok('the reminder reopens a put off warning', exists (select 1 from jsonb_array_elements(app.data_issues_of('seller', test.id('dc:seller'))) i where i ->> 'key' = 'seller_name'));
select test.throws('one reminder a day', format($$select app.door(%L, 'aal2', 'staff_do', 'data_check_remind', jsonb_build_object('id', %L, 'subject', 'seller'))$$, test.id('staff:dc_adm'), test.id('dc:seller')), '%in the last day%');
-- 0089: the limit is on the seller, whichever path staff use
select test.throws('the same seller through a sale waits a day', format($$select app.door(%L, 'aal2', 'staff_do', 'data_check_remind', jsonb_build_object('id', %L, 'subject', 'sale'))$$, test.id('staff:dc_adm'), test.id('dc:sale')), '%in the last day%');
select test.ok('so the seller got one email', (select count(*) from app.notification_outbox where code = 'seller_data_check' and to_address = 'dc-seller@example.test') = 1);
update app.data_check_reminder set sent_at = now() - interval '21 hours' where subject = 'seller' and subject_id = test.id('dc:seller');
select app.door(test.id('staff:dc_sal'), 'aal2', 'staff_do', 'data_check_remind', jsonb_build_object('id', test.id('dc:sale'), 'subject', 'sale'));
select test.ok('a sale reminder goes to its seller', (select count(*) from app.notification_outbox where code = 'seller_data_check' and to_address = 'dc-seller@example.test') = 2);
select test.throws('and the seller path waits a day after the sale one', format($$select app.door(%L, 'aal2', 'staff_do', 'data_check_remind', jsonb_build_object('id', %L, 'subject', 'seller'))$$, test.id('staff:dc_adm'), test.id('dc:seller')), '%in the last day%');
select app.door(test.id('staff:dc_adm'), 'aal2', 'staff_do', 'data_check_answer', jsonb_build_object('key', 'sale_name_mismatch', 'subject_id', test.id('dc:sale2'), 'answer', 'correct', 'reason', 'The seller signed with a married name'));
select test.throws('nothing open, nothing sent', format($$select app.door(%L, 'aal2', 'staff_do', 'data_check_remind', jsonb_build_object('id', %L, 'subject', 'sale'))$$, test.id('staff:dc_adm'), test.id('dc:sale2')), '%Nothing is open%');
select test.eq('no browser or web role runs the functions or reads the tables', has_function_privilege('service_role', 'app.data_check_answer_staff(jsonb)', 'execute') or has_function_privilege('anon', 'app.data_issues_of(text, uuid)', 'execute')
  or has_table_privilege('service_role', 'app.data_check_answer', 'select') or has_table_privilege('authenticated', 'app.data_check', 'select'), false);
