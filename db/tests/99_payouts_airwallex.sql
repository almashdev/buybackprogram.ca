-- 0077 Seller payouts through Airwallex: the seller's bank account, Admin verify, putting a ready payout on Airwallex, the
-- tick's claim (once, verified account only), settle on PAID exactly as a hand payout, refusals and failures coming off
-- Airwallex, no hand send while Airwallex has it, a changed bank account, the switch and the no-key switch-off.
select test.suite('payouts airwallex');
select test.mk_staff('awfin', 'finance'); select test.mk_staff('awadm', 'admin'); select test.mk_staff('awsales', 'sales');
create function pg_temp.d(p_who text, p_call text, p_name text, p jsonb default '{}') returns jsonb language sql as $$ select app.door(test.id('staff:' || p_who), 'aal2', p_call, p_name, p) $$;
create function pg_temp.bank(p_seller uuid, p_last4 text) returns jsonb language sql as $$
  select app.seller_bank_save(p_seller, jsonb_build_object('account_holder', 'Pat Example', 'institution_no', '001', 'transit_no', '12345', 'account_no', 'enc:v1:test-' || p_last4, 'account_last4', p_last4)) $$;
-- a seller with an approved ID, a signed sale with its final price settled and its payout due (fixture rows, flows skipped)
insert into app.seller (id, email, name, id_verified_until, payout_method, payout_detail) values (test.id('seller:aw'), 'aw-seller@example.test', 'Pat Example', now() + interval '1 year', 'etransfer', 'aw-seller@example.test');
create function pg_temp.sale(p_label text, p_code text, p_cents integer) returns uuid language plpgsql as $$
begin
  set local session_replication_role = replica;
  insert into app.sale (id, code, title, offer_cents, final_cents, status, seller_id) values (test.id('sale:' || p_label), p_code, 'iPhone 15', p_cents, p_cents, 'inspected', test.id('seller:aw'));
  insert into app.agreement (sale_id, template_version, body, sha256, signer_name, declarations) values (test.id('sale:' || p_label), 1, 'x', 'x', 'Pat Example', '{}');
  set local session_replication_role = origin;
  insert into app.payout (id, sale_id, seller_id, amount_cents, method) values (test.id('payout:' || p_label), test.id('sale:' || p_label), test.id('seller:aw'), p_cents, 'etransfer');
  return test.id('payout:' || p_label);
end $$;
select pg_temp.sale('a', 'BB-AWX001', 40000);

-- the seller's bank account
select test.ok('direct deposit is offered while Airwallex payouts are on', app.payout_methods() @> '[{"id":"bank"}]');
select test.throws('choosing direct deposit needs the bank account first', $$select app.seller_profile_save(test.id('seller:aw'), '{"payout_method":"bank"}')$$, 'bank account below first');
select test.throws('the institution number is checked', $$select app.seller_bank_save(test.id('seller:aw'), '{"account_holder":"Pat Example","institution_no":"1","transit_no":"12345","account_no":"enc","account_last4":"4567"}')$$, 'institution number');
select pg_temp.bank(test.id('seller:aw'), '4567');
select test.ok('saving it makes direct deposit the method, the details show the last four only', (select payout_method = 'bank' and payout_detail = 'Bank account ending 4567' from app.seller where id = test.id('seller:aw')));
select test.ok('the seller is told their payout details changed', exists (select 1 from app.notification_outbox where code = 'account_security_notice' and to_address = 'aw-seller@example.test'));
select test.eq('the Admins get a To-do to verify it', (select count(*) from app.todo where source like 'payout_bank:%' and done_at is null), 1::bigint);
select test.lives('saving the profile with direct deposit keeps the account', $$select app.seller_profile_save(test.id('seller:aw'), '{"payout_method":"bank"}')$$);
select test.eq('the web role cannot read the bank table', has_table_privilege('service_role', 'app.payout_bank', 'select'), false);

-- prepare, then Airwallex
update app.payout set method = 'bank' where id = test.id('payout:a');
select pg_temp.d('awfin', 'staff_do', 'payout_prepare', jsonb_build_object('id', test.id('payout:a')));
select test.throws('no verified account: not on Airwallex', format($$select pg_temp.d('awfin', 'staff_do', 'payout_awx_queue', '{"id":"%s"}')$$, test.id('payout:a')), 'not verified yet');
select test.throws('Finance cannot verify a bank account', format($$select pg_temp.d('awfin', 'admin_do', 'payout_bank_verify', '{"id":"%s"}')$$, (select id from app.payout_bank where party_id = test.id('seller:aw') and is_current)), 'administrators');
select test.throws('Sales cannot see the bank accounts', $$select pg_temp.d('awsales', 'staff_read', 'payout_banks')$$, 'Finance and administrators');
select pg_temp.d('awadm', 'admin_do', 'payout_bank_verify', jsonb_build_object('id', (select id from app.payout_bank where party_id = test.id('seller:aw') and is_current)));
select test.eq('verifying closes its To-do', (select count(*) from app.todo where source like 'payout_bank:%' and done_at is null), 0::bigint);
select pg_temp.d('awfin', 'staff_do', 'payout_awx_queue', jsonb_build_object('id', test.id('payout:a')));
select test.throws('put on Airwallex once', format($$select pg_temp.d('awfin', 'staff_do', 'payout_awx_queue', '{"id":"%s"}')$$, test.id('payout:a')), 'already with Airwallex');
select test.throws('no hand send while Airwallex has it', format($$select pg_temp.d('awfin', 'staff_do', 'payout_send', '{"id":"%s","reference":"ET123456"}')$$, test.id('payout:a')), 'being sent through Airwallex');
select test.throws('not marked failed while Airwallex has it', format($$select pg_temp.d('awfin', 'staff_do', 'payout_fail', '{"id":"%s","reason":"x"}')$$, test.id('payout:a')), 'Take it off Airwallex');
select test.ok('the payouts list shows it on Airwallex', (select (r -> 'awx' ->> 'queued')::boolean from jsonb_array_elements(pg_temp.d('awfin', 'staff_read', 'payouts_list') -> 'rows') r where r ->> 'id' = test.id('payout:a')::text));

-- the tick
select test.ok('due', (app.payout_awx_due() -> 'send') ? test.id('payout:a')::text);
select test.eq('claimed with the verified account and the payout amount', (select (c ->> 'amount_cents') || ':' || (c #>> '{bank,account_last4}') || ':' || (c ->> 'reference') from (select app.payout_awx_claim(test.id('payout:a')) c) x), '40000:4567:BuyBack BB-AWX001');
select test.eq('a second run cannot claim it', app.payout_awx_claim(test.id('payout:a')) ->> 'reason', 'Another run is sending it');
select app.payout_awx_beneficiary(test.id('payout:a'), 'ben_1');
select app.payout_awx_result(test.id('payout:a'), '{"transfer_id":"tr_bb_1","status":"PROCESSING"}');
select test.ok('a made transfer is not yet a sent payout', (select status = 'ready' and transfer_id = 'tr_bb_1' from app.payout where id = test.id('payout:a')));
select test.throws('an Admin cannot take a made transfer off Airwallex', format($$select pg_temp.d('awadm', 'admin_do', 'payout_awx_release', '{"id":"%s","checked":true}')$$, test.id('payout:a')), 'already made this transfer');
update app.payout set checked_at = now() - interval '16 minutes' where id = test.id('payout:a');
select test.ok('its status is read', app.payout_awx_due() -> 'check' @> jsonb_build_array(jsonb_build_object('id', test.id('payout:a'), 'transfer_id', 'tr_bb_1')));
select app.payout_awx_result(test.id('payout:a'), '{"status":"PAID"}');
select test.ok('PAID: recorded as sent with the transfer id, by who put it on Airwallex, the sale paid out', (select y.status = 'sent' and y.reference = 'Airwallex tr_bb_1' and y.sent_by = test.id('staff:awfin') and s.status = 'paid_out'
  from app.payout y join app.sale s on s.id = y.sale_id where y.id = test.id('payout:a')));
select test.ok('the seller gets the payout email, paid by direct deposit', (select vars ->> 'payout_method' = 'direct deposit to your bank account' from app.notification_outbox where code = 'payout_sent' and to_address = 'aw-seller@example.test'));
select test.eq('read again: nothing more happens', app.payout_awx_result(test.id('payout:a'), '{"status":"PAID"}'), 'sent');
select test.lives('a sent Airwallex payout that comes back can be marked failed', format($$select pg_temp.d('awfin', 'staff_do', 'payout_fail', '{"id":"%s","reason":"Bank returned it"}')$$, test.id('payout:a')));
select test.ok('and it leaves Airwallex, ready to be prepared again', (select status = 'failed' and awx_queued_at is null and transfer_id is null and request_id is null from app.payout where id = test.id('payout:a')));

-- a refusal on the first try comes off Airwallex; Finance is told
select pg_temp.sale('b', 'BB-AWX002', 30000);
update app.payout set method = 'bank' where id = test.id('payout:b');
select pg_temp.d('awfin', 'staff_do', 'payout_prepare', jsonb_build_object('id', test.id('payout:b')));
select pg_temp.d('awadm', 'staff_do', 'payout_awx_queue', jsonb_build_object('id', test.id('payout:b')));
select app.payout_awx_claim(test.id('payout:b'));
select app.payout_awx_result(test.id('payout:b'), '{"error":"account_number is invalid","final":true}');
select test.ok('refused: off Airwallex with the reason, no request id kept', (select awx_queued_at is null and request_id is null and awx_error like 'Airwallex refused it%' and status = 'ready' from app.payout where id = test.id('payout:b')));
select test.ok('Finance gets an urgent alert', exists (select 1 from app.alert where code = 'staff_risk_hold' and title like 'Airwallex refused the payout for BB-AWX002%'));
select test.lives('then it can be sent by hand', format($$select pg_temp.d('awfin', 'staff_do', 'payout_send', '{"id":"%s","reference":"ET998877"}')$$, test.id('payout:b')));

-- a transfer Airwallex fails later comes off Airwallex unpaid
select pg_temp.sale('c', 'BB-AWX003', 20000);
update app.payout set method = 'bank' where id = test.id('payout:c');
select pg_temp.d('awfin', 'staff_do', 'payout_prepare', jsonb_build_object('id', test.id('payout:c')));
select pg_temp.d('awfin', 'staff_do', 'payout_awx_queue', jsonb_build_object('id', test.id('payout:c')));
select app.payout_awx_claim(test.id('payout:c'));
select app.payout_awx_result(test.id('payout:c'), '{"transfer_id":"tr_bb_3","status":"PROCESSING"}');
select app.payout_awx_result(test.id('payout:c'), '{"status":"FAILED"}');
select test.ok('failed at Airwallex: not paid, off Airwallex, transfer cleared', (select status = 'ready' and awx_queued_at is null and transfer_id is null and request_id is null and awx_error like 'Airwallex failed transfer tr_bb_3%' from app.payout where id = test.id('payout:c')));

-- a new bank account while on Airwallex: never sent to an unverified account
select pg_temp.d('awfin', 'staff_do', 'payout_awx_queue', jsonb_build_object('id', test.id('payout:c')));
select test.eq('a new queueing gets a new request id', (app.payout_awx_claim(test.id('payout:c')) ->> 'request_id'), 'payout_' || replace(test.id('payout:c')::text, '-', '') || '_2');
select test.throws('not taken off while the tick is sending it', format($$select pg_temp.d('awadm', 'admin_do', 'payout_awx_release', '{"id":"%s","checked":true}')$$, test.id('payout:c')), 'sending it right now');
update app.payout set claimed_at = now() - interval '11 minutes' where id = test.id('payout:c');
select pg_temp.bank(test.id('seller:aw'), '9999');
select test.ok('a claimed payout stays on Airwallex (it may exist there), the others go back to Finance', (select awx_queued_at is not null and request_id is not null from app.payout where id = test.id('payout:c')));
select test.eq('the old account is refused at the claim', app.payout_awx_claim(test.id('payout:c')) ->> 'reason', 'The bank account changed after it was put on Airwallex');
select test.throws('an Admin takes it off only after checking Airwallex', format($$select pg_temp.d('awadm', 'admin_do', 'payout_awx_release', '{"id":"%s"}')$$, test.id('payout:c')), 'no transfer has the request id');
select pg_temp.d('awadm', 'admin_do', 'payout_awx_release', jsonb_build_object('id', test.id('payout:c'), 'checked', true));
select test.ok('released', (select awx_queued_at is null and request_id is null from app.payout where id = test.id('payout:c')));
select test.throws('the new account must be verified before Airwallex pays it', format($$select pg_temp.d('awfin', 'staff_do', 'payout_awx_queue', '{"id":"%s"}')$$, test.id('payout:c')), 'not verified yet');

-- something blocks the sale again after it was put on Airwallex: not sent
select pg_temp.sale('d', 'BB-AWX004', 10000);
update app.payout set method = 'bank' where id = test.id('payout:d');
update app.payout_bank set verified_at = now(), verified_by = test.id('staff:awadm') where party_id = test.id('seller:aw') and is_current;
select pg_temp.d('awfin', 'staff_do', 'payout_prepare', jsonb_build_object('id', test.id('payout:d')));
select pg_temp.d('awfin', 'staff_do', 'payout_awx_queue', jsonb_build_object('id', test.id('payout:d')));
update app.seller set id_verified_until = now() - interval '1 day' where id = test.id('seller:aw');
select test.ok('an ID that ran out stops the claim', app.payout_awx_claim(test.id('payout:d')) ->> 'reason' like 'Blocked: The seller''s ID is not approved%');
update app.seller set id_verified_until = now() + interval '1 year' where id = test.id('seller:aw');

-- the switch
select test.throws('Finance cannot turn Airwallex payouts off', $$select pg_temp.d('awfin', 'admin_do', 'payout_switch', '{"on":false}')$$, 'administrators');
select pg_temp.d('awadm', 'admin_do', 'payout_switch', '{"on":false}');
select test.ok('switched off: direct deposit is no longer offered and nothing is due', not app.payout_methods() @> '[{"id":"bank"}]' and app.payout_awx_due() -> 'send' = '[]'::jsonb);
select test.throws('switched off: not on Airwallex', format($$select pg_temp.d('awfin', 'staff_do', 'payout_awx_queue', '{"id":"%s"}')$$, test.id('payout:c')), 'switched off');
select pg_temp.d('awadm', 'admin_do', 'payout_switch', '{"on":true}');
select app.payout_awx_no_key();
select test.ok('no key on the server: the tick switches it off, logged', not (select on_ from app.payout_switch) and exists (select 1 from app.audit_log where action = 'payout.switch' and detail ->> 'why' = 'no key'));
update app.payout_switch set on_ = true where one;

-- deleting the account erases the bank account
insert into app.seller (id, email, name) values (test.id('seller:aw2'), 'aw-two@example.test', 'Lee Example');
select pg_temp.bank(test.id('seller:aw2'), '2468');
select app.seller_delete(test.id('seller:aw2'));
select test.ok('no account number is left after the account is deleted', (select bool_and(account_no = 'erased' and not is_current) from app.payout_bank where party_id = test.id('seller:aw2')));
