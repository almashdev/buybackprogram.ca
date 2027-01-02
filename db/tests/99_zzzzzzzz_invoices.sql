-- 0176 Invoices: who writes and who sees, numbers without gaps, HST, versions, payments, void, reminders, the private page and the books.
select test.suite('invoices');
select test.mk_staff('iv_fin', 'finance'), test.mk_staff('iv_root', 'admin'), test.mk_staff('iv_ada', 'sales'), test.mk_staff('iv_bob', 'sales'), test.mk_staff('iv_ivy', 'intake');
create function pg_temp.by(p_who text, p_call text, p_name text, p jsonb) returns jsonb language sql as $$ select app.door(test.id('staff:' || p_who), 'aal2', p_call, p_name, p) $$;
create function pg_temp.q(p_who text, p_name text, p jsonb) returns text language sql as $$ select format('select app.door(%L, ''aal2'', ''staff_do'', %L, %L)', test.id('staff:' || p_who), p_name, p) $$;
create function pg_temp.got(p_id uuid, variadic p_path text[]) returns text language sql as $$ select pg_temp.by('iv_fin', 'staff_read', 'invoice', jsonb_build_object('id', p_id)) #>> p_path $$;
create function pg_temp.mails(p_code text, p_to text) returns bigint language sql as $$ select count(*) from app.notification_outbox where code = p_code and to_address = p_to and status <> 'suppressed' $$;
create function pg_temp.bal(p_account text, p_party uuid default null) returns bigint language sql as $$ select coalesce(sum(debit_cents - credit_cents), 0)::bigint from app.journal_line where account_code = p_account and (p_party is null or party_id = p_party) $$;
create function pg_temp.draft(p_tag text, p_hst boolean, p jsonb default '{}') returns uuid language sql as $$
  select (pg_temp.by('iv_fin', 'staff_do', 'invoice_save', jsonb_build_object('to_name', 'Lee ' || p_tag, 'to_email', 'iv-' || p_tag || '@people.example', 'lines', jsonb_build_array(
    jsonb_build_object('description', 'Screens', 'quantity', '2.5', 'unit_cents', 1999, 'hst', p_hst), jsonb_build_object('description', 'Delivery', 'quantity', 1, 'unit_cents', 1000, 'hst', false))) || p) ->> 'id')::uuid $$;
insert into app.lead (kind, name, company, email, owner_id, status) values ('buy', 'Lou Example', 'Example Phones', 'iv-lou@people.example', test.id('staff:iv_ada'), 'contacted') returning id as lead \gset

-- who writes
select test.throws('Sales cannot write one', pg_temp.q('iv_ada', 'invoice_save', '{"to_name":"Lee","lines":[]}'), 'Only Finance');
select test.throws('Intake neither', pg_temp.q('iv_ivy', 'invoice_save', '{"to_name":"Lee","lines":[]}'), 'Only Finance');
select test.throws('and Intake opens no list', format('select app.door(%L, ''aal2'', ''staff_read'', ''invoices'', ''{}'')', test.id('staff:iv_ivy')), 'for Finance, Sales');
select test.throws('somebody has to be named', pg_temp.q('iv_fin', 'invoice_save', '{"to_name":" ","lines":[]}'), 'Write who the invoice is for');
select test.throws('a line needs a price', pg_temp.q('iv_fin', 'invoice_save', '{"to_name":"Lee","lines":[{"description":"Case"}]}'), 'Line 1: type the price');
select test.throws('a line needs words', pg_temp.q('iv_fin', 'invoice_save', '{"to_name":"Lee","lines":[{"description":" ","unit_cents":100}]}'), 'Line 1: say what');
select test.throws('a wrong address is refused in words', pg_temp.q('iv_fin', 'invoice_save', '{"to_name":"Lee","to_email":"lee at example","lines":[]}'), 'Check the email address');

-- cents, HST and the number
select pg_temp.draft('one', true) as one \gset
select test.eq('quantity times price, and HST only on the lines that charge it', concat_ws(' ', pg_temp.got(:'one', 'doc', 'subtotal_cents'), pg_temp.got(:'one', 'doc', 'hst_cents'), pg_temp.got(:'one', 'doc', 'total_cents')), '5998 650 6648');
select test.eq('the same form sent twice makes one invoice', pg_temp.draft('one', true), :'one'::uuid);
select test.eq('a draft has no number and no link', concat_ws('|', pg_temp.got(:'one', 'doc', 'number'), coalesce(pg_temp.got(:'one', 'link'), 'none')), 'Draft|none');
select test.throws('HST is refused while our number is not in Settings', pg_temp.q('iv_fin', 'invoice_send', jsonb_build_object('id', :'one')), 'GST/HST number is not in Settings');
update app.setting set value = '"12"' where key = 'invoice_hst_number';
select test.throws('and while it is not a number', pg_temp.q('iv_fin', 'invoice_send', jsonb_build_object('id', :'one')), 'GST/HST number is not in Settings');
select pg_temp.draft('two', false) as two \gset
select (select coalesce(max(number), 1000) from app.invoice) as base \gset
select test.eq('without HST it goes out', pg_temp.by('iv_fin', 'staff_do', 'invoice_send', jsonb_build_object('id', :'two')) ->> 'number', 'INV-' || (:base + 1));
update app.setting set value = '"123456789 RT0001"' where key = 'invoice_hst_number';
select pg_temp.by('iv_root', 'staff_do', 'invoice_send', jsonb_build_object('id', :'one')) as sent \gset
select test.eq('the next one has the next number, a refused send took none', :'sent'::jsonb ->> 'number', 'INV-' || (:base + 2));
select test.eq('sent twice is sent once', (pg_temp.by('iv_fin', 'staff_do', 'invoice_send', jsonb_build_object('id', :'one')) ->> 'repeat') || ' ' || pg_temp.mails('invoice_sent', 'iv-one@people.example'), 'true 1');
select test.eq('it is due after the days of Settings', pg_temp.got(:'one', 'doc', 'due_on'), (app.today_toronto() + 14)::text);
select test.throws('the next send so soon is refused', pg_temp.q('iv_fin', 'invoice_resend', jsonb_build_object('id', :'one')), 'a few minutes ago');
select test.throws('nothing is deleted', format('delete from app.invoice where id = %L', :'one'), 'never deleted');
select test.throws('a sent version is frozen', format('update app.invoice_version set notes = ''x'' where invoice_id = %L', :'one'), 'does not change');
select test.throws('and so are its lines', format('update app.invoice_line set unit_cents = 1 where version_id = (select id from app.invoice_version where invoice_id = %L)', :'one'), 'does not change');
select test.throws('and its number', format('update app.invoice set number = 5 where id = %L', :'one'), 'does not change');
insert into app.email_suppression (address, reason) values ('iv-bounce@people.example', 'bounce');
select pg_temp.draft('bounce', false) as bounce \gset
select test.throws('an address that bounced is said before it is sent', pg_temp.q('iv_fin', 'invoice_send', jsonb_build_object('id', :'bounce')), 'does not arrive');
select test.eq('handed over by Finance it still gets its number', pg_temp.by('iv_fin', 'staff_do', 'invoice_send', jsonb_build_object('id', :'bounce', 'by', 'hand')) ->> 'number', 'INV-' || (:base + 3));

-- the private page
select token from app.invoice where id = :'one' \gset
select test.eq('the link shows the invoice', app.invoice_page(:'token') ->> 'number', 'INV-' || (:base + 2));
select test.ok('and no id, no staff name, no other invoice', app.invoice_page(:'token')::text !~ '[0-9a-f]{8}-[0-9a-f]{4}-' and app.invoice_page(:'token')::text not like '%iv_fin%' and app.invoice_page(:'token')::text not like '%iv-two%');
select test.eq('a wrong link shows nothing', app.invoice_page(repeat('0', 64)), null::jsonb);
select test.eq('a draft has no page', (select app.invoice_page(token) from app.invoice where id = pg_temp.draft('nopage', false)), null::jsonb);
set role anon;
select test.throws('a browser reads no table of it', 'select 1 from app.invoice', 'permission denied');
select test.throws('and calls no function of it', format('select app.invoice_page(%L)', :'token'), 'permission denied');
reset role;

-- payments
select test.throws('Sales record no payment', pg_temp.q('iv_ada', 'invoice_pay', jsonb_build_object('id', :'one', 'method', 'bank', 'amount_cents', 100)), 'Only Finance');
select test.throws('more than is owed is refused', pg_temp.q('iv_fin', 'invoice_pay', jsonb_build_object('id', :'one', 'method', 'bank', 'amount_cents', 6649)), 'more than the $66.48');
select test.throws('cash is off until Settings allow it', pg_temp.q('iv_fin', 'invoice_pay', jsonb_build_object('id', :'one', 'method', 'cash', 'amount_cents', 100)), 'Cash on invoices is off');
select test.throws('not in the future', pg_temp.q('iv_fin', 'invoice_pay', jsonb_build_object('id', :'one', 'method', 'bank', 'amount_cents', 100, 'received_on', app.today_toronto() + 1)), 'future');
select pg_temp.by('iv_fin', 'staff_do', 'invoice_pay', jsonb_build_object('id', :'one', 'method', 'etransfer', 'amount_cents', 2000, 'reference', 'CA1')) ->> 'id' as pay \gset
select test.eq('pressed twice it is one payment', pg_temp.by('iv_fin', 'staff_do', 'invoice_pay', jsonb_build_object('id', :'one', 'method', 'etransfer', 'amount_cents', 2000, 'reference', 'CA1')) ->> 'id', :'pay');
select test.eq('partly paid', concat_ws(' ', pg_temp.got(:'one', 'doc', 'state'), pg_temp.got(:'one', 'doc', 'owed_cents')), 'partly_paid 4648');
select test.throws('a payment is not changed', format('update app.invoice_payment set amount_cents = 1 where id = %L', :'pay'), 'does not change');
select test.throws('nor deleted', format('delete from app.invoice_payment where id = %L', :'pay'), 'never deleted');
select test.throws('with money on it, it cannot be void', pg_temp.q('iv_fin', 'invoice_void', jsonb_build_object('id', :'one', 'why', 'Wrong person')), 'Undo the payments first');
select pg_temp.by('iv_fin', 'staff_do', 'invoice_pay', jsonb_build_object('id', :'one', 'method', 'bank', 'amount_cents', 4648));
select test.eq('paid', pg_temp.got(:'one', 'doc', 'state'), 'paid');
select test.throws('a paid one takes no more', pg_temp.q('iv_fin', 'invoice_pay', jsonb_build_object('id', :'one', 'method', 'bank', 'amount_cents', 1)), 'paid already');
select test.eq('a receipt for each, and the last says it is paid', (select string_agg(vars ->> 'is_paid', ',' order by vars ->> 'is_paid') from app.notification_outbox where code = 'invoice_receipt' and to_address = 'iv-one@people.example'), 'false,true');
select app.ledger_sweep('{"no_statement": true}');
select test.eq('the books: nothing left to collect on it', pg_temp.bal('1100', :'one'), 0::bigint);
select test.eq('its income and its HST once', (select string_agg(account_code || ':' || (credit_cents - debit_cents), ' ' order by account_code) from app.journal_line l join app.journal j on j.id = l.journal_id where j.ref = pg_temp.got(:'one', 'doc', 'number') and j.kind = 'invoice'), '1100:-6648 2100:650 4100:5998');
select test.throws('an undo needs a reason', pg_temp.q('iv_fin', 'invoice_pay_undo', jsonb_build_object('id', :'one', 'payment', :'pay')), 'Say why');
select pg_temp.by('iv_fin', 'staff_do', 'invoice_pay_undo', jsonb_build_object('id', :'one', 'payment', :'pay', 'why', 'It was for another invoice'));
select test.eq('undone: owed again, and the payment stays in the list', concat_ws(' ', pg_temp.got(:'one', 'doc', 'owed_cents'), (select count(*) from app.invoice_payment where invoice_id = :'one'), pg_temp.got(:'one', 'doc', 'payments', '1', 'amount_cents')), '2000 2');
select test.eq('its receipt does not go out', (select status from app.notification_outbox where dedupe_key = 'invoice-receipt:' || :'pay'), 'suppressed');
select app.ledger_sweep('{"no_statement": true}');
select test.eq('and the books say so', pg_temp.bal('1100', :'one'), 2000::bigint);

-- a change of a sent invoice
select pg_temp.by('iv_fin', 'staff_do', 'invoice_line_set', jsonb_build_object('id', :'one', 'description', 'Cables', 'unit_cents', 500, 'hst', true));
select test.eq('the person still has version 1 until the new one is sent', concat_ws(' ', app.invoice_page(:'token') ->> 'version', app.invoice_page(:'token') ->> 'total_cents', pg_temp.got(:'one', 'draft', 'total_cents')), '1 6648 7213');
select pg_temp.by('iv_fin', 'staff_do', 'invoice_change_drop', jsonb_build_object('id', :'one'));
select test.eq('a change can be dropped', pg_temp.got(:'one', 'draft'), null::text);
select test.throws('less than what was paid is refused', format('select pg_temp.by(''iv_fin'', ''staff_do'', ''invoice_save'', %L), pg_temp.by(''iv_fin'', ''staff_do'', ''invoice_send'', %L)', jsonb_build_object('id', :'one', 'lines', '[{"description":"Cable","unit_cents":100,"hst":false}]'::jsonb), jsonb_build_object('id', :'one')), 'less than the $46.48');
select pg_temp.by('iv_fin', 'staff_do', 'invoice_line_set', jsonb_build_object('id', :'one', 'description', 'Cables', 'unit_cents', 500, 'hst', true)), pg_temp.by('iv_fin', 'staff_do', 'invoice_send', jsonb_build_object('id', :'one'));
select test.eq('version 2 is out with the same number, and version 1 is kept', concat_ws(' ', app.invoice_page(:'token') ->> 'number', app.invoice_page(:'token') ->> 'version', pg_temp.by('iv_fin', 'staff_read', 'invoice', jsonb_build_object('id', :'one', 'version', 1)) #>> '{doc,total_cents}', pg_temp.by('iv_fin', 'staff_read', 'invoice', jsonb_build_object('id', :'one', 'version', 1)) #>> '{doc,replaced}'), 'INV-' || (:base + 2) || ' 2 6648 true');
select app.ledger_sweep('{"no_statement": true}'), app.ledger_sweep('{"no_statement": true}');
select test.eq('the books follow the new version only', pg_temp.bal('1100', :'one'), (7213 - 4648)::bigint);

-- void
select test.throws('void needs a reason', pg_temp.q('iv_fin', 'invoice_void', jsonb_build_object('id', :'two')), 'Say why');
select pg_temp.by('iv_fin', 'staff_do', 'invoice_void', jsonb_build_object('id', :'two', 'why', 'Order cancelled'));
select test.eq('a void invoice keeps its number and its page says so', (select concat_ws(' ', number, app.invoice_page(token) ->> 'state', app.invoice_page(token) ->> 'owed_cents') from app.invoice where id = :'two'), (:base + 1) || ' void 0');
select test.throws('it takes no payment', pg_temp.q('iv_fin', 'invoice_pay', jsonb_build_object('id', :'two', 'method', 'bank', 'amount_cents', 100)), 'was sent');
select test.throws('and no change', pg_temp.q('iv_fin', 'invoice_save', jsonb_build_object('id', :'two', 'notes', 'x')), 'is void');
select test.eq('an invoice that never left says nothing to anybody', pg_temp.mails('invoice_sent', 'iv-two@people.example') + pg_temp.mails('invoice_cancelled', 'iv-two@people.example'), 0::bigint);
select pg_temp.draft('gone', false) as gone \gset
select pg_temp.by('iv_fin', 'staff_do', 'invoice_send', jsonb_build_object('id', :'gone')); update app.notification_outbox set status = 'sent' where to_address = 'iv-gone@people.example';
select app.ledger_sweep('{"no_statement": true}');
select pg_temp.by('iv_fin', 'staff_do', 'invoice_void', jsonb_build_object('id', :'gone', 'why', 'Order cancelled'));
select app.ledger_sweep('{"no_statement": true}');
select test.eq('one that did leave is called off, and the books are even', pg_temp.mails('invoice_cancelled', 'iv-gone@people.example') || ' ' || pg_temp.bal('1100', :'gone'), '1 0');
select test.eq('every number is there, with no gap', (select count(*) = max(number) - min(number) + 1 from app.invoice where number is not null), true);
select test.eq('each step is in the audit log', (select string_agg(distinct action, ',' order by action) from app.audit_log where subject = :'one' and action like 'invoice.%'), 'invoice.paid,invoice.saved,invoice.sent,invoice.undone');

-- Sales
select pg_temp.draft('lou', true, jsonb_build_object('lead_id', :'lead', 'to_company', 'Example Phones')) as lou \gset
select pg_temp.by('iv_fin', 'staff_do', 'invoice_send', jsonb_build_object('id', :'lou'));
select test.eq('Sales see the invoices of their own leads only', concat_ws(' ', jsonb_array_length(pg_temp.by('iv_ada', 'staff_read', 'invoices', '{}') -> 'rows'), jsonb_array_length(pg_temp.by('iv_bob', 'staff_read', 'invoices', '{}') -> 'rows'), pg_temp.by('iv_ada', 'staff_read', 'invoices', '{}') ->> 'may_write'), '1 0 false');
select test.eq('and open them', pg_temp.by('iv_ada', 'staff_read', 'invoice', jsonb_build_object('id', :'lou')) ->> 'may_write', 'false');
select test.throws('not those of somebody else', format('select app.door(%L, ''aal2'', ''staff_read'', ''invoice'', %L)', test.id('staff:iv_bob'), jsonb_build_object('id', :'lou')), 'not found');
select test.eq('the activity list links it only for who may open it', (select count(*) from jsonb_array_elements(pg_temp.by('iv_ada', 'staff_read', 'activity_list', '{}')) x where x ->> 'url' = '/staff/invoices/' || :'lou') || ' ' || (select count(*) from jsonb_array_elements(pg_temp.by('iv_bob', 'staff_read', 'activity_list', '{}')) x where x ->> 'url' = '/staff/invoices/' || :'lou'), '1 0');
select test.eq('search finds it for Finance', (select count(*) from jsonb_array_elements(pg_temp.by('iv_fin', 'staff_read', 'desk_search', '{"q":"example phones"}')) x where x ->> 'kind' = 'invoice'), 1::bigint);
select test.eq('what is owed in all is the sum of the open ones', (pg_temp.by('iv_fin', 'staff_read', 'invoices', '{}') #>> '{totals,owed_cents}')::bigint, (select sum(v.total_cents - app.invoice_paid(i.id)) from app.invoice i join app.invoice_version v on v.invoice_id = i.id and v.version = i.version where i.status = 'sent'));

select pg_temp.by('iv_fin', 'staff_do', 'invoice_save', jsonb_build_object('party', :'lead', 'to_name', '')) ->> 'id' as picked \gset
select test.eq('picked by its id, a lead fills in who it is for', (select concat_ws('|', v.to_name, v.to_company, v.to_email, i.lead_id = :'lead'::uuid) from app.invoice i join app.invoice_version v on v.invoice_id = i.id where i.id = :'picked'), 'Lou Example|Example Phones|iv-lou@people.example|t');
select test.eq('the form finds people by name, with no phone number', (select string_agg(k, ',' order by k) from jsonb_object_keys(pg_temp.by('iv_fin', 'staff_read', 'invoice_form', '{"q":"example phones"}') -> 'people' -> 0) k), 'company,email,id,kind,name');
select test.throws('Sales do not open the form', format('select app.door(%L, ''aal2'', ''staff_read'', ''invoice_form'', ''{}'')', test.id('staff:iv_ada')), 'Only Finance');

-- a device sold in the shop is counted once
insert into app.resale_item (title, condition, price_cents, status) values ('iPhone 13 invoice test', 'good', 11300, 'reserved') returning id as item, number as itemno \gset
select format('[{"description":"iPhone 13","unit_cents":12000,"hst":true,"item_id":"%s"},{"description":"Case","unit_cents":1000,"hst":true}]', :'item') as shoplines \gset
select test.throws('a device that is not sold yet is refused', pg_temp.q('iv_fin', 'invoice_save', jsonb_build_object('to_name', 'Sam', 'lines', :'shoplines'::jsonb)), 'mark the device as sold');
update app.resale_item set status = 'sold', sold_at = now() where id = :'item';
select app.ledger_sweep('{"no_statement": true}');
select pg_temp.bal('1010') as bank, pg_temp.bal('4000') as shopinc, pg_temp.bal('4100') as ownin, pg_temp.bal('2100') as hst, (app.statement_lines(date_trunc('month', app.today_toronto())::date) ->> 'in_cents')::bigint as cashin \gset
select pg_temp.draft('shop', true, jsonb_build_object('lines', :'shoplines'::jsonb)) as shop \gset
select test.throws('one device is on one invoice', pg_temp.q('iv_fin', 'invoice_save', jsonb_build_object('to_name', 'Sam', 'lines', :'shoplines'::jsonb)), 'already on an invoice');
select pg_temp.by('iv_fin', 'staff_do', 'invoice_send', jsonb_build_object('id', :'shop'));
select app.ledger_sweep('{"no_statement": true}');
select test.eq('the sale leaves the bank and is owed; only what is on top is new', concat_ws(' ', pg_temp.bal('1010') - :bank, pg_temp.bal('1100', :'shop'), pg_temp.bal('4000') - :shopinc, pg_temp.bal('4100') - :ownin, pg_temp.bal('2100') - :hst), '-11300 14690 -2000 -1000 -390');
select pg_temp.by('iv_fin', 'staff_do', 'invoice_pay', jsonb_build_object('id', :'shop', 'method', 'etransfer', 'amount_cents', 14690));
select app.ledger_sweep('{"no_statement": true}');
select test.eq('paid: the bank has the total once', (pg_temp.bal('1010') - :bank) || ' ' || pg_temp.bal('1100', :'shop'), '3390 0');
select test.eq('the cash statement of the month adds only the line that is not a shop sale', (app.statement_lines(date_trunc('month', app.today_toronto())::date) ->> 'in_cents')::bigint - :cashin, 1130::bigint);
select test.eq('no money event is stuck', (select count(*) from app.todo where kind = 'ledger_failed' and done_at is null and detail like 'invoice%'), 0::bigint);
select test.eq('the whole book is in balance', (select sum(debit_cents - credit_cents)::bigint from app.journal_line), 0::bigint);

insert into app.resale_item (title, storage, condition, price_cents, status, sold_at) values ('iPhone 12 invoice test', '64GB', 'good', 30500, 'sold', now()) returning id as item2, number as itemno2 \gset
select pg_temp.draft('shop2', true, jsonb_build_object('lines', jsonb_build_array(jsonb_build_object('item_id', :'item2', 'hst', true)))) as shop2 \gset
select test.eq('a shop device brings its name and its price, and the total is that price', concat_ws('|', pg_temp.got(:'shop2', 'doc', 'lines', '0', 'description'), pg_temp.got(:'shop2', 'doc', 'total_cents')), 'iPhone 12 invoice test, 64GB (' || :'itemno2' || ')|30500');

-- reminders, with the limits of Settings (the days are moved by putting the due date in the past; the guard is off for that)
select pg_temp.draft('late', false) as late \gset
select pg_temp.by('iv_fin', 'staff_do', 'invoice_send', jsonb_build_object('id', :'late'));
create function pg_temp.days(p_id uuid, p_issued integer, p_due integer, p_told integer default null) returns jsonb language plpgsql as $$
begin
  set local session_replication_role = replica;
  update app.invoice_version set issued_on = app.today_toronto() + p_issued, due_on = app.today_toronto() + p_due where invoice_id = p_id;
  update app.invoice set reminded_on = app.today_toronto() + p_told where id = p_id and p_told is not null;
  set local session_replication_role = origin;
  return app.invoices_tick();
end $$;
create function pg_temp.told() returns bigint language sql as $$ select pg_temp.mails('invoice_reminder', 'iv-late@people.example') $$;
select pg_temp.days(:'late', -10, 4); select test.eq('four days before: nothing yet', pg_temp.told(), 0::bigint);
select pg_temp.days(:'late', -10, 3); select app.invoices_tick(); select test.eq('three days before: one reminder, once', pg_temp.told(), 1::bigint);
select pg_temp.days(:'late', -20, -1); select test.eq('a day late: Finance have a To do, the person no mail yet', pg_temp.told() || ' ' || (select count(*) from app.todo where source = 'invoice:' || :'late' and done_at is null and role = 'finance'), '1 1');
select pg_temp.days(:'late', -20, -7); select app.invoices_tick(); select test.eq('a week late: the first reminder, once', pg_temp.told(), 2::bigint);
select pg_temp.days(:'late', -40, -30, -7); select pg_temp.days(:'late', -50, -40, -7); select pg_temp.days(:'late', -60, -50, -7); select test.eq('three at most', pg_temp.told(), 4::bigint);
select pg_temp.by('iv_fin', 'staff_do', 'invoice_pay', jsonb_build_object('id', :'late', 'method', 'bank', 'amount_cents', 5998));
select test.eq('paid: the To do closes', (select count(*) from app.todo where source = 'invoice:' || :'late' and done_at is null), 0::bigint);

-- two leads of one person become one
insert into app.lead (kind, name, email, owner_id, status) values ('buy', 'Lou Example', 'iv-lou2@people.example', test.id('staff:iv_bob'), 'contacted') returning id as lead2 \gset
select pg_temp.by('iv_root', 'staff_do', 'lead_merge', jsonb_build_object('keep', :'lead2', 'drop', :'lead'));
select test.eq('their invoices go with the lead', jsonb_array_length(pg_temp.by('iv_bob', 'staff_read', 'invoices', jsonb_build_object('lead', :'lead2')) -> 'rows'), 2);
update app.setting set value = '""' where key = 'invoice_hst_number';
-- a To do or an activity line without a link stays in sight for a person who is not an Admin
insert into app.todo (title, priority, source) values ('Invoice test, no link', 2, 'iv_nolink');
select test.ok('a To do without a link is still there for Sales', exists (select 1 from jsonb_array_elements(pg_temp.by('iv_bob', 'staff_read', 'todos_list', '{}')) x where x ->> 'source' = 'iv_nolink'));

-- a second reader's findings
select pg_temp.by('iv_fin', 'staff_do', 'invoice_pay_undo', jsonb_build_object('id', :'late', 'payment', (select id from app.invoice_payment where invoice_id = :'late' and undone_at is null limit 1), 'why', 'The bank took it back'));
select app.invoices_tick();
select test.eq('a payment taken back on a late invoice: Finance have a To do again, once', (select count(*) from app.todo where source = 'invoice:' || :'late' and done_at is null), 1::bigint);
select token as old_link from app.invoice where id = :'late' \gset
update app.invoice set mailed_at = now() - interval '1 hour' where id = :'late';
select pg_temp.by('iv_fin', 'staff_do', 'invoice_resend', jsonb_build_object('id', :'late', 'to', 'IV-late@people.example'));
select test.eq('sent again to the same address: the link stays', (select token from app.invoice where id = :'late'), :'old_link');
select pg_temp.by('iv_fin', 'staff_do', 'invoice_resend', jsonb_build_object('id', :'late', 'to', 'iv-right@people.example'));
select test.ok('sent to another address: the first link is closed and the new one opens', app.invoice_page(:'old_link') is null and app.invoice_page((select token from app.invoice where id = :'late')) is not null
  and (select vars ->> 'invoice_token' from app.notification_outbox where to_address = 'iv-right@people.example' order by created_at desc limit 1) = (select token from app.invoice where id = :'late'));
select test.ok('the tax records are the books: HST of invoices by the day it was booked, and a void takes it back on its own day', (select coalesce(sum(hst), 0) from app.invoice_tax('2000-01-01', '2100-01-01'))
  = (select coalesce(sum(t.credit_cents - t.debit_cents), 0) from app.journal j join app.journal_line t on t.journal_id = j.id where t.account_code = '2100' and j.kind in ('invoice', 'invoice_back')) and exists (select 1 from app.invoice_tax('2000-01-01', '2100-01-01') where hst < 0));
