-- Release 5, part 1 (the CarmaCars release 48 port): texts that fall back, phone alerts that stay on, staff inactivity,
-- academy reminders and the Work chats step, evidence for every price deduction, the dispute kit, tips, lead sources.
select test.suite('r48 port');
select test.mk_staff('r5_admin', 'admin'); select test.mk_staff('r5_sales', 'sales'); select test.mk_staff('r5_intake', 'intake'); select test.mk_staff('r5_fin', 'finance');
create function pg_temp.d(p_who text, p_call text, p_name text, p jsonb default '{}') returns jsonb language sql as $$ select app.door(test.id('staff:' || p_who), 'aal2', p_call, p_name, p) $$;

-- ---------------------------------------------------------------- texts
insert into app.seller (id, email, name) values (test.id('r5-seller'), 'r5seller@example.test', 'Robin Example');
insert into app.sale (id, code, title, offer_cents, status, seller_id, owner_id, received_by, contact) values
  (test.id('r5-sale'), 'BB-R5S001', 'One phone', 30000, 'offered', test.id('r5-seller'), test.id('staff:r5_sales'), test.id('staff:r5_intake'), '{"name": "Robin Example", "email": "r5seller@example.test"}');
insert into app.text_outbox (id, to_phone, body, staff_name, sale_id) values (test.id('r5-t1'), '+15550100001', 'Your label is on its way - Sam', 'Sam', test.id('r5-sale'));
insert into app.text_outbox (id, to_phone, body, staff_name, sale_id, code) values (test.id('r5-t2'), '+15550100001', 'Your offer ends soon - Sam', 'Sam', test.id('r5-sale'), 'offer_reminder');
select app.texts_result(jsonb_build_array(jsonb_build_object('id', test.id('r5-t1'), 'ok', false, 'error', 'hub 422', 'final', true)));
select test.ok('a refused text Sales wrote is emailed to the seller instead', (select status = 'fell_back' from app.text_outbox where id = test.id('r5-t1'))
  and exists (select 1 from app.notification_outbox where code = 'text_fell_back' and dedupe_key = 'text-fallback:' || test.id('r5-t1') and to_address = 'r5seller@example.test'));
select app.texts_result(jsonb_build_array(jsonb_build_object('id', test.id('r5-t2'), 'ok', false, 'error', 'hub 402', 'paused', true)));
select test.ok('out of credits pauses texts; a notice whose email went is only marked', (select paused_at is not null from app.text_line_state)
  and (select status = 'fell_back' and outcome like '%email of the same notice went%' from app.text_outbox where id = test.id('r5-t2'))
  and not exists (select 1 from app.notification_outbox where dedupe_key = 'text-fallback:' || test.id('r5-t2')));
select test.ok('Admin is alerted once a day, not once per text', (select count(*) = 1 from app.alert where code = 'staff_texts_not_sending' and staff_id = test.id('staff:r5_admin')));
insert into app.text_outbox (id, to_phone, body, staff_name, sale_id) values (test.id('r5-t3'), '+15550100001', 'Second text - Sam', 'Sam', test.id('r5-sale')), (test.id('r5-t4'), '+15550100001', 'Third text - Sam', 'Sam', test.id('r5-sale'));
select test.ok('while paused, nothing is tried until the retry time', jsonb_array_length(app.texts_due(20)) = 0);
select test.ok('while paused, waiting texts fall back at once', (select count(*) = 2 from app.text_outbox where id in (test.id('r5-t3'), test.id('r5-t4')) and status = 'fell_back'));
update app.text_line_state set last_try_at = now() - interval '31 minutes';
insert into app.text_outbox (id, to_phone, body, staff_name, sale_id) values (test.id('r5-t5'), '+15550100001', 'Retry text - Sam', 'Sam', test.id('r5-sale')), (test.id('r5-t6'), '+15550100001', 'Another - Sam', 'Sam', test.id('r5-sale'));
select test.ok('after the retry time one text tries the line again', jsonb_array_length(app.texts_due(20)) = 1);
select app.texts_result(jsonb_build_array(jsonb_build_object('id', test.id('r5-t5'), 'ok', true)));
select test.ok('the first text that goes ends the pause', (select paused_at is null from app.text_line_state) and (select status = 'sent' from app.text_outbox where id = test.id('r5-t5')));
insert into app.text_outbox (id, to_phone, body, staff_name, sale_id, created_at) values (test.id('r5-t7'), '+15550100001', 'Old text - Sam', 'Sam', test.id('r5-sale'), now() - interval '3 hours');
update app.sale set status = 'accepted' where id = test.id('r5-sale');
insert into app.text_outbox (id, to_phone, body, staff_name, sale_id, code) values (test.id('r5-t8'), '+15550100001', 'Your offer ends soon - Sam', 'Sam', test.id('r5-sale'), 'offer_reminder');
select app.texts_due(20);
select test.ok('a text waiting past the limit is dropped, never sent late', (select status = 'dropped' from app.text_outbox where id = test.id('r5-t7')));
select test.ok('a reminder whose sale moved on is dropped', (select status = 'dropped' and outcome like '%moved on%' from app.text_outbox where id = test.id('r5-t8')));
select test.ok('a dropped text sends no late email', not exists (select 1 from app.notification_outbox where dedupe_key in ('text-fallback:' || test.id('r5-t7'), 'text-fallback:' || test.id('r5-t8'))));
update app.text_outbox set status = 'sent' where id = test.id('r5-t6');

-- ---------------------------------------------------------------- phone alerts that stay on
insert into app.push_device (id, staff_id, platform, token, device) values (test.id('r5-pd'), test.id('staff:r5_sales'), 'android', 'gone-r5-token-0123456789', 'Pixel');
insert into app.push_outbox (device_id, topic, urgent, payload) values (test.id('r5-pd'), 'test', false, '{}');
select app.push_result(jsonb_build_object('results', (select jsonb_agg(jsonb_build_object('id', id, 'outcome', 'gone')) from app.push_outbox where device_id = test.id('r5-pd'))));
select test.ok('a phone the push service dropped is recorded', exists (select 1 from app.push_lost where staff_id = test.id('staff:r5_sales') and device = 'Pixel' and reason = 'gone' and cleared_at is null));
select test.ok('the banner reads the lost phone', jsonb_array_length(pg_temp.d('r5_sales', 'staff_read', 'push_lost') -> 'lost') = 1);
select app.push_register(jsonb_build_object('staff_id', test.id('staff:r5_sales'), 'token', 'r5-new-token-0123456789abc', 'platform', 'android', 'device', 'Pixel'));
select test.ok('subscribing again clears it', not exists (select 1 from app.push_lost where staff_id = test.id('staff:r5_sales') and cleared_at is null));

-- ---------------------------------------------------------------- staff inactivity
select test.mk_staff('r5_idle', 'intake'); select test.mk_staff('r5_warn', 'sales'); select test.mk_staff('r5_boss', 'admin');
update app.setting set value = to_jsonb((current_date - 60)::text) where key = 'staff_inactive_grace_from';
update app.staff set created_at = now() - interval '20 days', last_seen_at = now() - interval '6 days' where id in (test.id('staff:r5_idle'), test.id('staff:r5_boss'));
update app.staff set created_at = now() - interval '20 days', last_seen_at = now() - interval '3 days 2 hours' where id = test.id('staff:r5_warn');
select app.staff_inactivity_run();
select test.ok('5 days without the portal suspends a staff account', (select suspended_at is not null from app.staff where id = test.id('staff:r5_idle')));
select test.ok('an Admin is never suspended', (select suspended_at is null from app.staff where id = test.id('staff:r5_boss')));
select test.ok('day 3 brings the warning email, once', (select inactive_warned_at is not null and suspended_at is null from app.staff where id = test.id('staff:r5_warn'))
  and exists (select 1 from app.notification_outbox where code = 'staff_inactive_warning' and to_address = 'r5_warn@example.test'));
select test.ok('the suspended person gets You no longer have access', exists (select 1 from app.notification_outbox where code = 'staff_suspended' and to_address = 'r5_idle@example.test'));
select test.throws('a suspended person cannot use the door', $$select app.door(test.id('staff:r5_idle'), 'aal2', 'staff_read', 'whoami', '{}')$$);
select test.ok('the session reads as suspended', (app.session_state('r5-sid', test.id('staff:r5_idle')) ->> 'suspended')::boolean);
select app.notify_staff('staff_payout_due', array['intake'], '{}'::jsonb, 'Test notice', '/staff', 'normal', 'r5-notice');
select test.ok('a suspended person gets no other staff email', not exists (select 1 from app.notification_outbox where dedupe_key = 'r5-notice:' || test.id('staff:r5_idle')));
select app.staff_restore_request(test.id('staff:r5_idle'));
select test.ok('asking for access back alerts Admin', exists (select 1 from app.alert where code = 'staff_restore_requested' and staff_id = test.id('staff:r5_admin')));
select test.throws('Sales cannot restore access', $$select app.door(test.id('staff:r5_sales'), 'aal2', 'admin_do', 'staff_restore', jsonb_build_object('staff_id', test.id('staff:r5_idle')))$$);
select pg_temp.d('r5_admin', 'admin_do', 'staff_restore', jsonb_build_object('staff_id', test.id('staff:r5_idle')));
select test.ok('Admin restores access and the person is told', (select suspended_at is null from app.staff where id = test.id('staff:r5_idle'))
  and exists (select 1 from app.notification_outbox where code = 'staff_access_restored' and to_address = 'r5_idle@example.test'));
update app.setting set value = to_jsonb(current_date::text) where key = 'staff_inactive_grace_from';

-- ---------------------------------------------------------------- academy reminders and Work chats
select test.mk_staff('r5_fresh', 'sales');
update app.staff set created_at = now() - interval '2 days 1 hour', last_seen_at = now() where id = test.id('staff:r5_fresh');
select app.academy_nudge_run();
select test.ok('no academy progress for two days brings a reminder', exists (select 1 from app.notification_outbox where code = 'staff_academy_nudge' and to_address = 'r5_fresh@example.test')
  or not exists (select 1 from app.academy_path_section where path_code = 'sales'));
select app.academy_nudge_run();
select test.ok('the same reminder is not sent twice', (select count(*) <= 1 from app.notification_outbox where code = 'staff_academy_nudge' and to_address = 'r5_fresh@example.test'));
select test.eq('the member tag is written for them', pg_temp.d('r5_fresh', 'staff_read', 'work_chats') ->> 'tag', 'r5_fresh - Sales');
select test.ok('Sales see the Sales group', jsonb_array_length(pg_temp.d('r5_fresh', 'staff_read', 'work_chats') -> 'groups') = 2);
select test.throws('joining needs both ticks', $$select pg_temp.d('r5_fresh', 'staff_do', 'work_chat_confirm', '{"grp": "team", "joined": true}')$$, 'Tick both');
select pg_temp.d('r5_fresh', 'staff_do', 'work_chat_confirm', '{"grp": "team", "joined": true, "tag_set": true}');
select test.ok('the step is recorded with the tag', exists (select 1 from app.staff_chat_join where staff_id = test.id('staff:r5_fresh') and grp = 'team' and tag = 'r5_fresh - Sales'));
-- gone home: a person at work takes turns with new leads (0182), and the tests after this one are about other things
update app.staff set last_seen_at = now() - interval '1 day' where id = test.id('staff:r5_fresh');

-- ---------------------------------------------------------------- evidence for every price deduction
insert into app.sale (id, code, title, offer_cents, status, seller_id, owner_id, received_by, received_at) values
  (test.id('r5-ev'), 'BB-R5E001', 'Two phones', 50000, 'received', test.id('r5-seller'), test.id('staff:r5_sales'), test.id('staff:r5_intake'), now());
insert into app.sale_device (id, sale_id, n, model_name, quoted_condition, unit_cents, graded_condition, final_unit_cents, graded_at, graded_by, imei, lock_state) values
  (test.id('r5-ev1'), test.id('r5-ev'), 1, 'iPhone 13', 'good', 30000, 'fair', 22000, now(), test.id('staff:r5_intake'), '356938035643809', 'none'),
  (test.id('r5-ev2'), test.id('r5-ev'), 2, 'iPhone 12', 'good', 20000, 'good', 20000, now(), test.id('staff:r5_intake'), null, 'none');
update app.sale_device set imei_check = 'pending' where sale_id = test.id('r5-ev');
insert into app.document (kind, sale_id, storage_key, content_type, bytes, sha256, by_staff) values ('intake_photo', test.id('r5-ev'), 'intake/r5-ev-0', 'image/jpeg', 100, 'aa', test.id('staff:r5_intake'));
select test.ok('a deduction without evidence is listed with what is missing', (app.deduction_evidence(test.id('r5-ev')) ->> 'missing_count')::integer = 1
  and (select jsonb_array_length(e -> 'missing') = 3 from jsonb_array_elements(app.deduction_evidence(test.id('r5-ev')) -> 'devices') e));
select test.throws('the inspection cannot finish with a deduction that lacks evidence', $$select pg_temp.d('r5_intake', 'staff_do', 'intake_finish', jsonb_build_object('id', test.id('r5-ev'), 'reason', 'Screen scratches'))$$, 'Attach the evidence');
update app.sale_device set grade_note = 'Deep scratches on the screen' where id = test.id('r5-ev1');
select test.ok('Intake gets a To do naming what is missing', exists (select 1 from app.todo where source = 'sale_evidence:' || test.id('r5-ev') and done_at is null and role = 'intake' and detail like '%photo%'));
select test.throws('an Admin override needs a reason', $$select pg_temp.d('r5_admin', 'staff_do', 'intake_finish', jsonb_build_object('id', test.id('r5-ev'), 'reason', 'Screen scratches', 'evidence_override', 'ok'))$$, 'Attach the evidence');
insert into app.document (kind, sale_id, device_id, storage_key, content_type, bytes, sha256, by_staff) values
  ('intake_photo', test.id('r5-ev'), test.id('r5-ev1'), 'intake/r5-ev-1', 'image/jpeg', 100, 'bb', test.id('staff:r5_intake')), ('intake_photo', test.id('r5-ev'), test.id('r5-ev1'), 'intake/r5-ev-2', 'image/jpeg', 100, 'cc', test.id('staff:r5_intake'));
select pg_temp.d('r5_intake', 'staff_do', 'imei_check_set', jsonb_build_object('device_id', test.id('r5-ev1'), 'result', 'clear', 'note', 'Checked on the carrier list'));
select test.ok('with the evidence attached the To do closes', not exists (select 1 from app.todo where source = 'sale_evidence:' || test.id('r5-ev') and done_at is null));
select pg_temp.d('r5_intake', 'staff_do', 'intake_finish', jsonb_build_object('id', test.id('r5-ev'), 'reason', 'Screen scratches'));
select test.eq('then the final offer goes', (select status from app.sale where id = test.id('r5-ev')), 'final_offer_sent');
select test.ok('a device paid as offered needs no deduction evidence', (select count(*) = 1 from jsonb_array_elements(app.deduction_evidence(test.id('r5-ev')) -> 'devices')));

-- ---------------------------------------------------------------- the dispute kit
select test.throws('Sales cannot open a dispute', $$select pg_temp.d('r5_sales', 'staff_do', 'dispute_open', '{"kind": "payout", "ref": "BB-R5E001", "amount_cents": 8000, "claim": "x", "respond_by": "2099-01-01"}')$$);
select test.throws('a dispute needs its due date', $$select pg_temp.d('r5_fin', 'staff_do', 'dispute_open', '{"kind": "payout", "ref": "BB-R5E001", "amount_cents": 8000, "claim": "The seller says the phone had no scratches"}')$$, 'due');
select pg_temp.d('r5_fin', 'staff_do', 'dispute_open', jsonb_build_object('kind', 'payout', 'reason', 'deduction', 'ref', 'R5E001', 'amount_cents', 8000, 'claim', 'The seller says the phone had no scratches', 'respond_by', current_date + 2));
select test.ok('the pack carries the letter, the devices, the deduction evidence and the notices', (select (x ? 'letter') and jsonb_array_length(x -> 'devices') = 2 and (x -> 'deductions' ->> 'missing_count')::integer = 0 and x -> 'notices' is not null
  from (select pg_temp.d('r5_fin', 'staff_read', 'dispute_pack', jsonb_build_object('id', id)) x from app.dispute where sale_id = test.id('r5-ev')) q));
select test.ok('the letter answers the reason', (select pg_temp.d('r5_fin', 'staff_read', 'dispute_pack', jsonb_build_object('id', id)) ->> 'letter' like '%did not match that description%' from app.dispute where sale_id = test.id('r5-ev')));
select test.ok('Finance get a To do for the answer', exists (select 1 from app.todo t join app.dispute d on t.source = 'dispute:' || d.id where d.sale_id = test.id('r5-ev') and t.done_at is null));
select app.disputes_tick(); select app.disputes_tick();
select test.ok('the deadline alert goes once', (select count(*) = 1 from app.alert a where a.code = 'staff_dispute_due' and a.staff_id = test.id('staff:r5_fin')));
select test.throws('closing a dispute needs how it ended', $$select pg_temp.d('r5_fin', 'staff_do', 'dispute_update', jsonb_build_object('id', (select id from app.dispute where sale_id = test.id('r5-ev')), 'status', 'won'))$$, 'how it ended');

-- ---------------------------------------------------------------- tips
select app.ledger_sweep('{"no_statement": true, "limit": 100000}');
create temp table r5_base as select account_code, sum(debit_cents - credit_cents)::bigint b from app.journal_line group by 1;
create function pg_temp.bal(p_code text) returns bigint language sql as $$
  select (coalesce((select sum(debit_cents - credit_cents) from app.journal_line where account_code = p_code), 0) - coalesce((select b from r5_base where account_code = p_code), 0))::bigint $$;
insert into app.sale (id, code, title, offer_cents, final_cents, status, seller_id, owner_id, received_by) values
  (test.id('r5-tip'), 'BB-R5T001', 'A phone', 20000, 20000, 'inspected', test.id('r5-seller'), test.id('staff:r5_sales'), test.id('staff:r5_intake'));
insert into app.payout (id, sale_id, seller_id, amount_cents, method) values (test.id('r5-tip-pay'), test.id('r5-tip'), test.id('r5-seller'), 20000, 'etransfer');
select app.ledger_sweep('{"no_statement": true}');
select test.ok('a tip is offered while the payout waits', (app.tip_state(test.id('r5-tip')) ->> 'allowed')::boolean and jsonb_array_length(app.tip_state(test.id('r5-tip')) -> 'options') = 3);
select test.throws('a tip above the limit is refused', $$select app.seller_act(null, test.id('r5-seller'), test.id('r5-tip'), 'tip', '{"cents": 9000}')$$, 'more than');
select app.seller_act(null, test.id('r5-seller'), test.id('r5-tip'), 'tip', '{"cents": 2001}');
select test.ok('the tip comes off the payout', (select amount_cents = 17999 and tip_cents = 2001 from app.payout where id = test.id('r5-tip-pay')));
select test.ok('half to the salesperson (the odd cent too), half to the person who received the device',
  (select ts.cents from app.tip_share ts join app.tip t on t.id = ts.tip_id where t.sale_id = test.id('r5-tip') and ts.staff_id = test.id('staff:r5_sales')) = 1001
  and (select ts.cents from app.tip_share ts join app.tip t on t.id = ts.tip_id where t.sale_id = test.id('r5-tip') and ts.staff_id = test.id('staff:r5_intake')) = 1000);
select test.throws('one tip per sale', $$select app.seller_act(null, test.id('r5-seller'), test.id('r5-tip'), 'tip', '{"cents": 500}')$$, 'already');
select test.eq('each person sees their own tips', (pg_temp.d('r5_intake', 'staff_read', 'my_tips') ->> 'total_cents')::integer, 1000);
update app.payout set status = 'sent', sent_at = now() where id = test.id('r5-tip-pay');
select app.ledger_sweep('{"no_statement": true}');
select test.ok('the books: the seller is square, the tips are owed to staff, the device costs what was agreed', pg_temp.bal('2000') = 0 and pg_temp.bal('2220') = -2001 and pg_temp.bal('1200') = 20000);

-- ---------------------------------------------------------------- leads: source, search terms, landing page, repeats
select app.lead_capture('{"kind": "contact", "email": "r5lead@example.test", "name": "Jo Example", "message": "Do you buy iPads?", "referrer": "https://chatgpt.com/", "path": "/sell-ipad"}');
select test.ok('a visit from ChatGPT reads as ChatGPT, with the landing page', exists (select 1 from app.lead where email = 'r5lead@example.test' and source_channel = 'ChatGPT' and landing_path = '/sell-ipad'));
select test.eq('search words are kept when the engine sends them', app.lead_terms('https://www.google.com/search?q=sell+my+iphone+13', '{}'), 'sell my iphone 13');
select test.eq('Google with an ad click reads as Google Ads', app.lead_channel('https://www.google.com/', '{"source": "google", "medium": "cpc"}', 'website'), 'Google Ads');
select app.lead_capture('{"kind": "contact", "email": "R5Lead@example.test", "phone": "+15550100009", "name": "Jo Example", "message": "Following up"}');
select test.ok('the same person again is marked a repeat', exists (select 1 from app.lead n join app.lead o on o.id = n.duplicate_of where lower(n.email) = 'r5lead@example.test' and o.message = 'Do you buy iPads?'));
select pg_temp.d('r5_sales', 'staff_do', 'lead_merge', jsonb_build_object('keep', (select id from app.lead where message = 'Do you buy iPads?' and email = 'r5lead@example.test'), 'drop', (select id from app.lead where message = 'Following up' and lower(email) = 'r5lead@example.test')));
select test.ok('merging closes the repeat and fills in the phone', exists (select 1 from app.lead where message = 'Do you buy iPads?' and email = 'r5lead@example.test' and phone = '+15550100009')
  and exists (select 1 from app.lead where message = 'Following up' and merged_into is not null and status = 'lost'));
select test.throws('Intake cannot merge leads', $$select pg_temp.d('r5_intake', 'staff_do', 'lead_merge', '{}')$$);
