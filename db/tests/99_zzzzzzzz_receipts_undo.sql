-- 0184: receipts, who paid and paid back, repeating costs, the monthly To do; a wrong step on a sale set right.
select test.suite('99 receipts and undo');
select test.mk_staff('ru_sal', 'sales'); select test.mk_staff('ru_int', 'intake'); select test.mk_staff('ru_fin', 'finance'); select test.mk_staff('ru_fin2', 'finance'); select test.mk_staff('ru_adm', 'admin');
create temp table keep as select key, value from app.setting where key in ('device_test_required', 'id_check_required', 'dropoff_address_text');
update app.setting set value = 'false' where key in ('device_test_required', 'id_check_required'); update app.setting set value = '"1 Example St, Toronto"' where key = 'dropoff_address_text';
create function pg_temp.door(p_who text, p_call text, p_name text, p jsonb default '{}') returns jsonb language sql as $$ select app.door(test.id('staff:ru_' || p_who), 'aal2', p_call, p_name, p) $$;
-- what the database answers: the refusal in its words, or ok
create function pg_temp.says(p_who text, p_name text, p jsonb) returns text language plpgsql as $$ begin perform pg_temp.door(p_who, 'staff_do', p_name, p); return 'ok'; exception when others then return sqlerrm; end $$;
create function pg_temp.bal(p_code text, p_party uuid default null) returns bigint language sql as $$ select coalesce(sum(debit_cents - credit_cents), 0)::bigint from app.journal_line where account_code = p_code and (p_party is null or party_id = p_party) $$;

-- ---------------------------------------------------------------- 1. expenses
select app.today_toronto() as today \gset
-- what the files before this one left to post and to remind is done first, so the counts below are this file's own
select app.ledger_tick(); select app.sale_reminders();
select pg_temp.bal('1010') as bank0, pg_temp.bal('6200') as soft0 \gset
select pg_temp.door('fin', 'staff_do', 'expense_add', jsonb_build_object('spent_on', :'today', 'category', 'software', 'amount_cents', '11300', 'tax_cents', '1300', 'vendor', 'RU Software', 'paid_by', test.id('staff:ru_sal'))) ->> 'id' as e1 \gset
select test.eq('a cost a person paid is owed to that person', pg_temp.bal('2230', test.id('staff:ru_sal'))::text, '-11300');
select test.eq('and leaves the bank alone', (pg_temp.bal('1010') - :bank0)::text, '0');
select test.eq('the cost is in the books without its tax', (pg_temp.bal('6200') - :soft0)::text, '10000');
select test.eq('an unknown person is refused', pg_temp.says('fin', 'expense_add', jsonb_build_object('spent_on', :'today', 'category', 'software', 'amount_cents', '100', 'vendor', 'RU Software', 'paid_by', gen_random_uuid())), 'Choose who paid from the list.');
select test.ok('Intake does not record a pay back', pg_temp.says('int', 'expense_paid_back', jsonb_build_object('id', :'e1', 'on', :'today')) like 'This is for Finance%');
select test.ok('not before the expense', pg_temp.says('fin', 'expense_paid_back', jsonb_build_object('id', :'e1', 'on', :'today'::date - 1)) like 'Give the day it was paid back%');
select test.eq('Finance record the pay back', pg_temp.says('fin', 'expense_paid_back', jsonb_build_object('id', :'e1', 'on', :'today', 'from', '1010')), 'ok');
select test.eq('nothing is owed now', pg_temp.bal('2230', test.id('staff:ru_sal'))::text, '0');
select test.eq('the bank paid it once', (pg_temp.bal('1010') - :bank0)::text, '-11300');
select test.ok('not twice', pg_temp.says('fin', 'expense_paid_back', jsonb_build_object('id', :'e1', 'on', :'today')) like '%already marked%');
select test.ok('a paid back one is not removed', pg_temp.says('fin', 'expense_remove', jsonb_build_object('id', :'e1')) like '%Undo that first%');
select test.eq('the pay back is undone', pg_temp.says('fin', 'expense_paid_back_undo', jsonb_build_object('id', :'e1')), 'ok');
select test.eq('it is owed again', pg_temp.bal('2230', test.id('staff:ru_sal'))::text, '-11300');
select pg_temp.says('fin', 'expense_paid_back', jsonb_build_object('id', :'e1', 'on', :'today', 'from', '1020'));
select app.ledger_sweep('{"no_statement": true}'); select app.ledger_sweep('{"no_statement": true}');
select test.eq('recorded again it posts once more, and once only', pg_temp.bal('2230', test.id('staff:ru_sal'))::text || ' ' || (select count(*) from app.journal where source_key like 'expense_back:' || :'e1' || '%'), '0 2');
select pg_temp.door('fin', 'staff_do', 'expense_add', jsonb_build_object('spent_on', :'today', 'category', 'other', 'amount_cents', '500', 'vendor', 'RU Own', 'paid_by', test.id('staff:ru_fin'))) ->> 'id' as e2 \gset
select test.ok('nobody records their own pay back', pg_temp.says('fin', 'expense_paid_back', jsonb_build_object('id', :'e2', 'on', :'today')) like 'Somebody else records%');
select test.eq('a colleague does', pg_temp.says('fin2', 'expense_paid_back', jsonb_build_object('id', :'e2', 'on', :'today')), 'ok');

-- the receipt
select test.ok('a key the server did not make is refused', pg_temp.says('fin', 'expense_receipt_add', jsonb_build_object('id', :'e1', 'key', '../../etc', 'content_type', 'application/pdf', 'bytes', 10, 'sha256', 'x')) like 'Add a photo or a PDF%');
select test.ok('another type is refused', pg_temp.says('fin', 'expense_receipt_add', jsonb_build_object('id', :'e1', 'key', 'receipts/ru/one.html', 'content_type', 'text/html', 'bytes', 10, 'sha256', 'x')) like 'Add a photo or a PDF%');
select pg_temp.door('fin', 'staff_do', 'expense_receipt_add', jsonb_build_object('id', :'e1', 'key', 'receipts/ru/one.pdf', 'content_type', 'application/pdf', 'bytes', 10, 'sha256', 'x')) ->> 'id' as d1 \gset
select test.eq('the same file sent twice is one receipt', pg_temp.door('fin', 'staff_do', 'expense_receipt_add', jsonb_build_object('id', :'e1', 'key', 'receipts/ru/one.pdf', 'content_type', 'application/pdf', 'bytes', 10, 'sha256', 'x')) ->> 'id', :'d1');
select test.ok('Finance open it', app.document_open(:'d1', test.id('staff:ru_fin'), null, null) is not null);
select test.ok('Sales and Intake do not', app.document_open(:'d1', test.id('staff:ru_sal'), null, null) is null and app.document_open(:'d1', test.id('staff:ru_int'), null, null) is null);
select pg_temp.door('fin', 'staff_do', 'expense_receipt_add', jsonb_build_object('id', :'e1', 'key', 'receipts/ru/two.jpg', 'content_type', 'image/jpeg', 'bytes', 10, 'sha256', 'y')) ->> 'id' as d2 \gset
select test.eq('the page shows the new one', (select x #>> '{receipt,id}' from jsonb_array_elements(pg_temp.door('fin', 'staff_read', 'money_view') -> 'expenses') x where x ->> 'id' = :'e1'), :'d2');
select test.ok('the old one leaves in 30 days', (select purge_after > now() + interval '29 days' from app.document where id = :'d1'));
select test.ok('no receipt needs its reason', pg_temp.says('fin', 'expense_no_receipt', jsonb_build_object('id', :'e2', 'why', '')) like 'Say why%');
select test.ok('e2 waits for its receipt', pg_temp.door('fin', 'staff_read', 'money_view') -> 'waiting' -> 'missing' @> jsonb_build_array(jsonb_build_object('id', :'e2')));
select pg_temp.door('fin', 'staff_do', 'expense_no_receipt', jsonb_build_object('id', :'e2', 'why', 'Bank fee on the statement'));
select test.ok('with its reason it does not', not pg_temp.door('fin', 'staff_read', 'money_view') -> 'waiting' -> 'missing' @> jsonb_build_array(jsonb_build_object('id', :'e2')));

-- repeating costs: days of a month, and the first working day
select test.eq('the 31st in a short month', app.expense_month_day('2027-02-01', 31)::text, '2027-02-28');
select test.eq('the first working day', (select string_agg(app.first_working_day(d::date)::text, ' ' order by d) from unnest(array['2027-01-15', '2027-05-01', '2027-07-01', '2026-09-20', '2027-03-01']::date[]) d), '2026-09-01 2027-01-04 2027-03-01 2027-05-03 2027-07-02');
select test.eq('Labour Day on the 1st moves it', app.first_working_day('2025-09-01')::text, '2025-09-02');
-- everything older is answered first, so the To do below holds these two alone
update app.expense set no_receipt_why = 'older test data' where no_receipt_why is null and app.expense_waiting() -> 'missing' @> jsonb_build_array(jsonb_build_object('id', id));
select date_trunc('month', :'today'::date - interval '1 month')::date as last_month \gset
select count(*) as exp0 from app.expense \gset
create temp table st as select month from app.company_statement where month in (:'last_month', date_trunc('month', :'today'::date)) and status = 'final'; update app.company_statement set status = 'draft' where month in (select month from st);
select pg_temp.door('fin', 'staff_do', 'expense_add', jsonb_build_object('spent_on', :'last_month', 'category', 'rent', 'amount_cents', '200000', 'tax_cents', '0', 'vendor', 'RU Landlord', 'repeat', true)) ->> 'id' as e3 \gset
select id as rep from app.expense_repeat where vendor = 'RU Landlord' \gset
select test.eq('it comes back on the same day of the next month', (select next_on::text from app.expense_repeat where id = :'rep'), date_trunc('month', :'today'::date)::date::text);
-- the tick on the first working day of this month, in the morning
select (app.first_working_day(:'today')::timestamp + interval '9 hours') at time zone 'America/Toronto' as first9 \gset
select (app.first_working_day(:'today')::timestamp - interval '15 hours') at time zone 'America/Toronto' as before9 \gset
select app.expenses_tick(:'before9');
select test.eq('not before the first working day', (select count(*) from app.todo where source like 'expense_check:%')::text, '0');
select app.expenses_tick(:'first9'); select app.expenses_tick(:'first9'::timestamptz + interval '1 day');
select test.eq('a draft waits, and the books do not know it', (select count(*) from app.expense_draft where repeat_id = :'rep' and decided_at is null)::text || (select count(*) - :exp0 from app.expense), '11');
select test.eq('Finance get one To do that opens the list', (select count(*) || ' ' || min(role) || ' ' || min(url) from app.todo where source like 'expense_check:%'), '1 finance /staff/money?show=check');
select test.ok('it says which', (select title = '1 expense has no receipt and 1 repeating cost waits' and detail like 'Confirm: RU Landlord, $2,000,%' and detail like '%No receipt: RU Landlord%' from app.todo where source like 'expense_check:%'));
select id as draft from app.expense_draft where repeat_id = :'rep' \gset
select test.ok('Sales do not confirm', pg_temp.says('sal', 'expense_draft_confirm', jsonb_build_object('id', :'draft')) like 'This is for Finance%');
select pg_temp.door('fin', 'staff_do', 'expense_draft_confirm', jsonb_build_object('id', :'draft', 'spent_on', date_trunc('month', :'today'::date)::date, 'amount_cents', '210000')) ->> 'id' as e4 \gset
select test.eq('confirmed it is in the books', (select amount_cents::text from app.expense where id = :'e4') || (select count(*) from app.journal where source_key = 'expense:' || :'e4'), '2100001');
select test.eq('next month starts from the confirmed amount', (select amount_cents::text from app.expense_repeat where id = :'rep'), '210000');
select test.ok('a draft is answered once', pg_temp.says('fin', 'expense_draft_confirm', jsonb_build_object('id', :'draft')) like '%already answered%');
select test.eq('the To do stays while a receipt is missing', (select count(*) from app.todo where source like 'expense_check:%' and done_at is null)::text, '1');
select pg_temp.door('fin', 'staff_do', 'expense_receipt_add', jsonb_build_object('id', x, 'key', 'receipts/ru/' || x || '.jpg', 'content_type', 'image/jpeg', 'bytes', 10, 'sha256', 'z')) from unnest(array[:'e3', :'e4']) x;
select test.eq('and closes by itself with the last one', (select count(*) from app.todo where source like 'expense_check:%' and done_at is null)::text, '0');
select pg_temp.door('fin', 'staff_do', 'expense_repeat_stop', jsonb_build_object('id', :'rep'));
select app.expenses_tick(now() + interval '70 days');
select test.eq('a stopped cost does not come back', (select count(*) from app.expense_draft where repeat_id = :'rep')::text, '1');
update app.company_statement set status = 'final' where month in (select month from st);
select test.eq('the books balance', (select sum(debit_cents - credit_cents)::text from app.journal_line), '0');

-- ---------------------------------------------------------------- 2. steps of a sale
create function pg_temp.signed(p_key text) returns uuid language plpgsql as $$
declare l uuid; t text;
begin
  l := (app.lead_capture(jsonb_build_object('kind', 'sell', 'name', 'Ru Example', 'email', p_key || '@undo.example.test', 'phone', '+1555010' || lpad((500 + floor(random() * 290))::integer::text, 4, '0'), 'dedupe_key', 'undo-' || p_key, 'device', '{"route":"mail"}'::jsonb,
    'quote_id', app.quote_make('{"model": "iphone-15", "storage": "128GB", "condition": "like-new"}') ->> 'quote_id')) ->> 'id')::uuid;
  t := app.accept_now((select token from app.lead where id = l)) ->> 'token';
  perform app.seller_act(t, null, null, 'accept', jsonb_build_object('name', 'Ru Example', 'address', '{"line1":"1 Example St","city":"Toronto","province":"ON","postal":"M5V 1A1"}'::jsonb, 'payout_method', 'etransfer', 'payout_detail', 'pay@undo.example.test', 'declares', '{"owner":true,"not_stolen":true,"signed_out":true,"truthful":true}'::jsonb));
  return (select id from app.sale where token = t);
end $$;
create function pg_temp.grade(p_sale uuid, p_cond text) returns void language plpgsql as $$
declare d uuid := (select id from app.sale_device where sale_id = p_sale);
begin
  perform pg_temp.door('int', 'staff_do', 'intake_grade', jsonb_build_object('device_id', d, 'condition', p_cond, 'serial', 'RU' || upper(left(replace(d::text, '-', ''), 8)), 'lock_state', 'none', 'wipe_method', 'factory_reset', 'note', 'Checked by hand'));
  perform pg_temp.door('int', 'staff_do', 'imei_check_set', jsonb_build_object('device_id', d, 'result', 'clear', 'note', 'Checked on the national blacklist site'));
  perform app.document_add(jsonb_build_object('kind', 'intake_photo', 'sale_id', p_sale, 'device_id', d, 'key', 'intake/ru/' || gen_random_uuid() || '.jpg', 'content_type', 'image/jpeg', 'bytes', 1000, 'sha256', 'x', 'staff_id', test.id('staff:ru_int'))) from generate_series(1, 3);
end $$;
create function pg_temp.mails(p_sale uuid, p_code text, p_status text) returns text language sql as $$ select count(*)::text from app.notification_outbox where code = p_code and vars ->> 'sale_id' = p_sale::text and status = p_status $$;
create function pg_temp.all_mail() returns text language sql as $$ select (select count(*) from app.notification_outbox) || '/' || (select count(*) from app.text_outbox) || '/' || (select count(*) from app.push_outbox) $$;
create function pg_temp.undo(p_who text, p_sale uuid, p_step text, p_why text default 'Wrong sale') returns text language sql as $$ select pg_temp.says(p_who, 'sale_step_undo', jsonb_build_object('id', p_sale, 'step', p_step, 'reason', p_why)) $$;

select pg_temp.signed('one') as s1 \gset
select code as c1 from app.sale where id = :'s1' \gset
select test.ok('a step that is not done is not undone', pg_temp.undo('int', :'s1', 'received') like 'That step is not done%');
-- label
select pg_temp.door('int', 'staff_do', 'label_set', jsonb_build_object('id', :'s1', 'tracking', 'RUAA11112222'));
select app.document_add(jsonb_build_object('kind', 'label', 'sale_id', :'s1', 'key', 'labels/ru/one.pdf', 'content_type', 'application/pdf', 'bytes', 1000, 'sha256', 'x', 'staff_id', test.id('staff:ru_int')));
select test.ok('a reason is needed', pg_temp.undo('int', :'s1', 'label', ' ') like 'Say what was wrong%');
select test.ok('Finance do not undo it', pg_temp.undo('fin', :'s1', 'label') like 'This is for Intake, Sales%');
select pg_temp.all_mail() as m0 \gset
select test.eq('Sales may send a label, so they undo it', pg_temp.undo('sal', :'s1', 'label', 'Wrong parcel'), 'ok');
select test.eq('the sale waits for its label', (select status || coalesce(label_tracking, '-') || coalesce(label_sent_at::text, '-') from app.sale where id = :'s1'), 'accepted--');
select test.eq('nothing new goes out', pg_temp.all_mail(), :'m0');
select test.eq('the waiting email is stopped', pg_temp.mails(:'s1', 'device_label_ready', 'queued') || pg_temp.mails(:'s1', 'device_label_ready', 'suppressed'), '01');
select test.eq('the update leaves the seller''s list', (select count(*) from app.seller_notice where code = 'device_label_ready' and dedupe_key like '%' || :'s1' || '%')::text, '0');
select test.ok('the wrong label file leaves', (select purge_after <= now() from app.document where sale_id = :'s1' and kind = 'label'));
select test.eq('the To do is open again', (select count(*) from app.todo where source = 'sale_route:' || :'s1' and done_at is null)::text, '1');
select test.eq('who, why, before and after are kept', (select (actor = test.id('staff:ru_sal')::text)::text || ' ' || (detail ->> 'reason') || ' ' || (detail #>> '{before,label_tracking}') || ' ' || (detail #>> '{before,status}') || ' ' || (detail #>> '{after,status}') from app.audit_log where action = 'sale_step_undo' and subject = :'c1'), 'true Wrong parcel RUAA11112222 label_sent accepted');
select pg_temp.door('int', 'staff_do', 'label_set', jsonb_build_object('id', :'s1', 'tracking', 'RUAA11112222'));
select test.eq('the right label sends its email again, also with the same number', pg_temp.mails(:'s1', 'device_label_ready', 'queued'), '1');
-- a label sent four days ago, received by mistake
update app.sale set label_sent_at = now() - interval '4 days', accepted_at = now() - interval '5 days' where id = :'s1';
set session_replication_role = replica; update app.agreement set signed_at = signed_at - interval '5 days' where sale_id = :'s1'; set session_replication_role = origin;
select pg_temp.door('int', 'staff_do', 'intake_receive', jsonb_build_object('id', :'s1'));
select test.ok('a later step holds the one before', pg_temp.undo('int', :'s1', 'label') like 'A later step depends on it. Undo "Received" first.');
select test.ok('Sales do not receive, so they do not undo it', pg_temp.undo('sal', :'s1', 'received') like 'This step belongs to Intake%');
update app.notification_outbox set status = 'sent', sent_at = now() where code = 'device_received' and vars ->> 'sale_id' = :'s1';
select pg_temp.all_mail() as m0 \gset
select test.eq('Intake undo it', pg_temp.undo('int', :'s1', 'received'), 'ok');
select test.eq('back to where it was', (select status || coalesce(received_at::text, '-') || coalesce(received_by::text, '-') from app.sale where id = :'s1'), 'label_sent--');
select app.sale_reminders();
select test.eq('and no reminder runs after it', pg_temp.all_mail(), :'m0');
select test.eq('what was sent stays on record', pg_temp.mails(:'s1', 'device_received', 'sent'), '1');
select test.eq('the bench To do closed', (select count(*) from app.todo where source = 'sale_inspect:' || :'s1' and done_at is null)::text, '0');
select pg_temp.door('int', 'staff_do', 'intake_receive', jsonb_build_object('id', :'s1'));
select test.eq('the right day sends the message again', pg_temp.mails(:'s1', 'device_received', 'queued'), '1');
-- the time
select test.ok('not in the future', pg_temp.says('int', 'sale_step_move', jsonb_build_object('id', :'s1', 'step', 'received', 'at', now() + interval '1 hour', 'reason', 'Late')) like 'That time has not come%');
select test.ok('not before the step before it', pg_temp.says('int', 'sale_step_move', jsonb_build_object('id', :'s1', 'step', 'received', 'at', now() - interval '6 days', 'reason', 'Late')) like 'The step before it was on%');
select test.ok('a time is needed', pg_temp.says('int', 'sale_step_move', jsonb_build_object('id', :'s1', 'step', 'received', 'at', 'noon', 'reason', 'Late')) like 'Give the day and the time%');
select pg_temp.all_mail() as m0 \gset
select test.eq('Intake set the day it came', pg_temp.says('int', 'sale_step_move', jsonb_build_object('id', :'s1', 'step', 'received', 'at', to_char((now() - interval '2 days') at time zone 'America/Toronto', 'YYYY-MM-DD"T"HH24:MI'), 'reason', 'Came on the day before yesterday')), 'ok');
select test.ok('two days ago', (select received_at between now() - interval '2 days 2 minutes' and now() - interval '2 days' + interval '1 minute' from app.sale where id = :'s1'));
select test.ok('the time before is kept', (select (detail #>> '{before,at}')::timestamptz > now() - interval '1 hour' from app.audit_log where action = 'sale_step_move' and subject = :'c1'));
select test.eq('nobody is told of a corrected time', pg_temp.all_mail(), :'m0');
select test.eq('pressed today, so Intake may still undo it', (select x ->> 'closed' from jsonb_array_elements(pg_temp.door('int', 'staff_read', 'sale_get', jsonb_build_object('id', :'s1')) -> 'steps') x where x ->> 'step' = 'received'), null);
-- a signature after the step: its time is not moved past it
select signed_at as signed0 from app.agreement where sale_id = :'s1' \gset
set session_replication_role = replica; update app.agreement set signed_at = now() - interval '1 day' where sale_id = :'s1'; reset session_replication_role;
select test.ok('a step is not moved past the signature of the seller', pg_temp.says('adm', 'sale_step_move', jsonb_build_object('id', :'s1', 'step', 'received', 'at', now() - interval '1 hour', 'reason', 'Late')) like 'The seller signed on%');
set session_replication_role = replica; update app.agreement set signed_at = :'signed0' where sale_id = :'s1'; reset session_replication_role;
-- inspected: the payout leaves with it
select pg_temp.grade(:'s1', 'like-new');
select test.ok('once the inspection started the device is here', pg_temp.undo('adm', :'s1', 'received') like 'The inspection of a device%');
select pg_temp.bal('2000') as owed0 \gset
select pg_temp.door('int', 'staff_do', 'intake_finish', jsonb_build_object('id', :'s1')); select app.ledger_sweep('{"no_statement": true}');
select id as p1 from app.payout where sale_id = :'s1' \gset
select test.ok('the payout is in the books', pg_temp.bal('2000') < :owed0);
select test.eq('Intake undo the inspection', pg_temp.undo('int', :'s1', 'inspected', 'Wrong grade'), 'ok');
select test.eq('it is on the bench, without a price', (select status || coalesce(final_cents::text, '-') || coalesce(inspected_at::text, '-') from app.sale where id = :'s1'), 'received--');
select test.eq('the payout is cancelled and out of the books', (select status from app.payout where id = :'p1') || (pg_temp.bal('2000') - :owed0), 'void0');
select test.eq('its emails are stopped', pg_temp.mails(:'s1', 'device_inspected_ok', 'queued') || pg_temp.mails(:'s1', 'staff_payout_due', 'queued'), '00');
select test.eq('the bench To do is open', (select count(*) from app.todo where source = 'sale_inspect:' || :'s1' and done_at is null)::text, '1');
select pg_temp.door('int', 'staff_do', 'intake_finish', jsonb_build_object('id', :'s1'));
select id as p2 from app.payout where sale_id = :'s1' and status = 'due' \gset
select test.eq('finished again: one payout, one email', pg_temp.mails(:'s1', 'device_inspected_ok', 'queued') || (select count(*) from app.payout where sale_id = :'s1' and status <> 'void'), '11');
select pg_temp.door('fin', 'staff_do', 'payout_prepare', jsonb_build_object('id', :'p2'));
select test.ok('prepared for paying: an Admin only', pg_temp.undo('int', :'s1', 'inspected') like 'Finance has prepared this payout%');
select test.eq('an Admin may', pg_temp.undo('adm', :'s1', 'inspected'), 'ok');
select test.eq('and Finance read not to pay', (select count(*) from app.todo where source = 'payout_undone:' || :'p2' and role = 'finance' and done_at is null)::text, '1');
select pg_temp.door('int', 'staff_do', 'intake_finish', jsonb_build_object('id', :'s1'));
select id as p3 from app.payout where sale_id = :'s1' and status = 'due' \gset
select pg_temp.door('fin', 'staff_do', 'payout_prepare', jsonb_build_object('id', :'p3')); update app.payout set approved_by = test.id('staff:ru_adm'), approved_at = now(), status = 'approved' where id = :'p3' and needs_approval;
select pg_temp.door('fin2', 'staff_do', 'payout_send', jsonb_build_object('id', :'p3', 'reference', 'RU-1'));
select test.ok('paid: every step stays, for an Admin too', pg_temp.undo('adm', :'s1', 'inspected') like 'Money was paid%' and pg_temp.undo('adm', :'s1', 'received') like 'Money was paid%');
-- the history says it in order
select test.ok('the history shows what was undone', (select count(*) filter (where x ->> 'undone' is not null) = 4 from jsonb_array_elements(pg_temp.door('adm', 'staff_read', 'sale_get', jsonb_build_object('id', :'s1')) -> 'history') x));
select test.eq('and the page lists every correction', jsonb_array_length(pg_temp.door('adm', 'staff_read', 'sale_get', jsonb_build_object('id', :'s1')) -> 'step_fixes')::text, '5');

-- a final offer: undone before the answer, never after it
select pg_temp.signed('two') as s2 \gset
select pg_temp.door('int', 'staff_do', 'intake_receive', jsonb_build_object('id', :'s2')); select pg_temp.grade(:'s2', 'good');
select pg_temp.door('int', 'staff_do', 'intake_finish', jsonb_build_object('id', :'s2', 'reason', 'Scratches on the back'));
select test.eq('a lower final offer waits', (select status from app.sale where id = :'s2'), 'final_offer_sent');
select test.eq('undone before the seller answers', pg_temp.undo('int', :'s2', 'inspected'), 'ok');
select pg_temp.door('int', 'staff_do', 'intake_finish', jsonb_build_object('id', :'s2', 'reason', 'Scratches on the back'));
select test.eq('the new final offer goes out again', pg_temp.mails(:'s2', 'final_offer_ready', 'queued'), '1');
select app.final_offer_decide(:'s2', false);
select test.ok('after the answer it stays', pg_temp.undo('adm', :'s2', 'inspected') like 'The seller has answered%');
-- returned
select pg_temp.door('int', 'staff_do', 'return_ship', jsonb_build_object('id', :'s2', 'tracking', 'RUBACK123456'));
select test.eq('the return is undone', pg_temp.undo('int', :'s2', 'returned', 'Still on the shelf'), 'ok');
select test.eq('it waits to go back', (select status || coalesce(returned_at::text, '-') || coalesce(closed_at::text, '-') || coalesce(return_tracking, '-') from app.sale where id = :'s2'), 'return_due---');
select test.eq('with its To do', (select count(*) from app.todo where source = 'sale_return:' || :'s2' and done_at is null)::text, '1');
select pg_temp.door('int', 'staff_do', 'return_ship', jsonb_build_object('id', :'s2', 'handed_back', true));
-- another day: an Admin only
set session_replication_role = replica; update app.agreement set signed_at = signed_at - interval '5 days' where sale_id = :'s2'; set session_replication_role = origin;
update app.sale_history set at = at - interval '2 days' where sale_id = :'s2'; update app.sale set received_at = received_at - interval '2 days', inspected_at = inspected_at - interval '2 days', final_decided_at = final_decided_at - interval '2 days', returned_at = returned_at - interval '1 day' where id = :'s2';
select test.ok('the day after, Intake cannot', pg_temp.undo('int', :'s2', 'returned') like 'This was recorded on%only an Admin%');
select test.ok('nor correct the time', pg_temp.says('int', 'sale_step_move', jsonb_build_object('id', :'s2', 'step', 'returned', 'at', now(), 'reason', 'Late')) like 'This was recorded on%');
select test.eq('an Admin can', pg_temp.undo('adm', :'s2', 'returned'), 'ok');

-- a drop-off: its words, and a label set over it by mistake
select pg_temp.signed('three') as s3 \gset
select pg_temp.door('int', 'staff_do', 'dropoff_set', jsonb_build_object('id', :'s3', 'at', now() + interval '3 days'));
select pg_temp.door('int', 'staff_do', 'label_set', jsonb_build_object('id', :'s3', 'tracking', 'RUCC11112222'));
select pg_temp.undo('int', :'s3', 'label');
select test.eq('the seller never heard of the label: the drop-off stands', (select status || route || (dropoff_at is not null) from app.sale where id = :'s3'), 'dropoff_bookeddropofftrue');
select pg_temp.door('int', 'staff_do', 'intake_receive', jsonb_build_object('id', :'s3'));
select test.eq('a drop-off is called that', (select x ->> 'name' from jsonb_array_elements(pg_temp.door('int', 'staff_read', 'sale_get', jsonb_build_object('id', :'s3')) -> 'steps') x), 'Drop-off done');
select test.eq('the drop-off is undone', pg_temp.undo('int', :'s3', 'received'), 'ok');
select test.eq('and is booked as before', (select status from app.sale where id = :'s3'), 'dropoff_booked');
-- signed again after the step: it stays
select pg_temp.door('int', 'staff_do', 'intake_receive', jsonb_build_object('id', :'s3'));
set session_replication_role = replica; update app.agreement set signed_at = now() + interval '1 second' where sale_id = :'s3'; set session_replication_role = origin;
select test.ok('a bill signed after the step holds it', pg_temp.undo('adm', :'s3', 'received') like 'The seller signed after this step%');
select test.throws('no other way goes back', format($$update app.sale set status = 'accepted' where id = %L$$, :'s3'), 'cannot go from');

update app.setting s set value = k.value from keep k where k.key = s.key;
