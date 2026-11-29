-- Release 4, part 6: the books. Balanced, never changed, every money event posted once, reports, the return, close.
select test.suite('ledger');
select test.mk_staff('lg_admin', 'admin'); select test.mk_staff('lg_fin', 'finance'); select test.mk_staff('lg_sales', 'sales');
create function pg_temp.d(p_who text, p_call text, p_name text, p jsonb default '{}') returns jsonb language sql as $$ select app.door(test.id('staff:' || p_who), 'aal2', p_call, p_name, p) $$;
-- earlier suites made money events: post them now and measure this file's own changes from here
select app.ledger_sweep('{"no_statement": true, "limit": 100000}');
create temp table l37_base as select account_code, sum(debit_cents - credit_cents)::bigint b from app.journal_line group by 1;
create function pg_temp.bal(p_code text) returns bigint language sql as $$
  select (coalesce((select sum(debit_cents - credit_cents) from app.journal_line where account_code = p_code), 0) - coalesce((select b from l37_base where account_code = p_code), 0))::bigint $$;

select test.throws('an entry that does not balance is refused', $$select app.ledger_post('test:bad', 'manual', app.today_toronto(), null, 'Bad entry', '[{"a":"1010","cents":100},{"a":"6900","cents":-90}]')$$, 'does not balance');

-- a seller payout: due, sent with its fee
insert into app.seller (id, email, name) values (test.id('l37-seller'), 'books@example.test', 'Robin Example');
insert into app.sale (id, code, title, offer_cents, status, seller_id, bonus_cents) values (test.id('l37-sale'), 'BB-L37001', 'One phone', 30000, 'final_offer_accepted', test.id('l37-seller'), 1000);
insert into app.sale_device (id, sale_id, n, model_name, quoted_condition, unit_cents, final_unit_cents) values (test.id('l37-dev'), test.id('l37-sale'), 1, 'iPhone 13', 'good', 30000, 30000);
insert into app.payout (id, sale_id, seller_id, kind, amount_cents, method, status) values (test.id('l37-pay'), test.id('l37-sale'), test.id('l37-seller'), 'payout', 31000, 'etransfer', 'approved');
select app.ledger_sweep('{"no_statement": true}');
select test.ok('a payout due puts the device in inventory, the bonus in expenses, and owes the seller', pg_temp.bal('1200') = 30000 and pg_temp.bal('5010') = 1000 and pg_temp.bal('2000') = -31000);
select test.ok('payouts owed names the seller', exists (select 1 from jsonb_array_elements(pg_temp.d('lg_fin', 'staff_read', 'accounting', '{"view":"payouts"}') -> 'rows') x where (x ->> 'cents')::bigint = 31000 and x ->> 'name' = 'Robin Example'));
update app.payout set status = 'sent', sent_at = now() where id = test.id('l37-pay');
select app.ledger_sweep('{"no_statement": true}');
select test.ok('a payout sent clears what is owed and books the e-Transfer fee', pg_temp.bal('2000') = 0 and pg_temp.bal('1010') = -31150 and pg_temp.bal('6400') = 150);
select app.ledger_sweep('{"no_statement": true}');
select test.ok('the sweep is idempotent', (select count(*) = 3 from app.journal where ref = 'BB-L37001'));

-- a shop sale: income and tax out of the price, the device's cost out of inventory
insert into app.resale_item (id, sale_device_id, title, condition, price_cents, status, sold_at) values (test.id('l37-item'), test.id('l37-dev'), 'iPhone 13 128GB', 'good', 45200, 'sold', now());
select app.ledger_sweep('{"no_statement": true}');
select test.ok('a shop sale books income, GST/HST and the cost of the device', pg_temp.bal('4000') = -40000 and pg_temp.bal('2100') = -5200 and pg_temp.bal('5000') = 30000 and pg_temp.bal('1200') = 0);

-- a correction after payout: money back from the seller of a device already sold
insert into app.payout (sale_id, seller_id, kind, amount_cents, method, status, sent_at) values (test.id('l37-sale'), test.id('l37-seller'), 'correction', -5000, 'etransfer', 'sent', now());
select app.ledger_sweep('{"no_statement": true}');
select test.ok('money back after payout is an inventory adjustment', pg_temp.bal('5900') = -5000);

-- expenses with GST/HST, removed with a reversal
select pg_temp.d('lg_fin', 'staff_do', 'expense_add', jsonb_build_object('spent_on', app.today_toronto(), 'category', 'software', 'amount_cents', '11300', 'tax_cents', '1300', 'vendor', 'Example Software'));
select test.ok('an expense posts at once with its input tax credit', pg_temp.bal('6200') = 10000 and pg_temp.bal('1300') = 1300);
select test.throws('the tax must be less than the total', $$select pg_temp.d('lg_fin', 'staff_do', 'expense_add', jsonb_build_object('spent_on', app.today_toronto(), 'category', 'software', 'amount_cents', '100', 'tax_cents', '100', 'vendor', 'Example'))$$, 'less than');
select pg_temp.d('lg_fin', 'staff_do', 'expense_remove', jsonb_build_object('id', (select id from app.expense where vendor = 'Example Software')));
select test.ok('a removed expense is reversed in the books', pg_temp.bal('6200') = 0 and pg_temp.bal('1300') = 0);

-- partner and Sales commissions
insert into app.partner (id, name, slug) values (test.id('l37-partner'), 'Example Repair', 'example-repair-l37');
insert into app.partner_earning (partner_id, sale_id, cents) values (test.id('l37-partner'), test.id('l37-sale'), 2000);
select app.ledger_sweep('{"no_statement": true}');
select test.ok('a partner commission earned is owed to the partner', pg_temp.bal('6010') = 2000 and pg_temp.bal('2300') = -2000);
update app.partner_earning set paid_at = now(), paid_ref = 'ET-1' where partner_id = test.id('l37-partner');
select app.ledger_sweep('{"no_statement": true}');
select test.ok('and cleared when paid', pg_temp.bal('2300') = 0);

-- reports
select test.ok('the trial balance balances', (select sum((r ->> 'debit_cents')::bigint) = sum((r ->> 'credit_cents')::bigint) from jsonb_array_elements(pg_temp.d('lg_fin', 'staff_read', 'accounting', '{"view":"tb"}') -> 'rows') r));
select test.ok('the balance sheet balances', (select (v ->> 'assets_cents')::bigint = (v ->> 'liabilities_cents')::bigint + (v ->> 'equity_cents')::bigint from (select pg_temp.d('lg_fin', 'staff_read', 'accounting', '{"view":"bs"}') v) x));
select test.ok('the GST/HST return shows line 103 from shop sales', (select (l ->> 'cents')::bigint >= 5200 from jsonb_array_elements(pg_temp.d('lg_fin', 'staff_read', 'accounting', '{"view":"tax"}') -> 'lines') l where l ->> 'line' = '103'));
select test.ok('the general ledger lists the lines', jsonb_array_length(pg_temp.d('lg_fin', 'staff_read', 'accounting', '{"view":"gl"}') -> 'rows') > 5);
select test.throws('Sales cannot read the books', $$select pg_temp.d('lg_sales', 'staff_read', 'accounting', '{"view":"tb"}')$$, 'Finance');

-- the books are never changed
select test.throws('an entry cannot be changed', $$update app.journal set memo = 'changed' where ref = 'BB-L37001'$$, 'cannot be changed');
select test.throws('a line cannot be removed', $$delete from app.journal_line where account_code = '6400'$$, 'cannot be changed');

-- manual entries, reversals and the audit log
select pg_temp.d('lg_fin', 'staff_do', 'ledger_entry', '{"memo":"Opening bank balance","account_1":"1010","debit_1":"500.00","account_2":"3000","credit_2":"500.00"}');
select test.ok('a manual entry posts and is in the audit log', pg_temp.bal('3000') = -50000 and exists (select 1 from app.audit_log where action = 'ledger.entry'));
select test.throws('debits must equal credits', $$select pg_temp.d('lg_fin', 'staff_do', 'ledger_entry', '{"memo":"Off","account_1":"1010","debit_1":"5","account_2":"3000","credit_2":"4"}')$$, 'must be equal');
select pg_temp.d('lg_fin', 'staff_do', 'ledger_entry', jsonb_build_object('action', 'reverse', 'id', (select id from app.journal where memo = 'Opening bank balance')));
select test.ok('a reversal undoes it', pg_temp.bal('3000') = 0);
select test.throws('an entry is reversed once', format($$select pg_temp.d('lg_fin', 'staff_do', 'ledger_entry', '{"action":"reverse","id":"%s"}')$$, (select id from app.journal where memo = 'Opening bank balance')), 'already reversed');

-- month close
select pg_temp.d('lg_fin', 'staff_do', 'ledger_period', jsonb_build_object('month', (date_trunc('month', now()) - interval '2 months')::date));
select test.throws('a closed month takes no manual entry', format($$select pg_temp.d('lg_fin', 'staff_do', 'ledger_entry', '{"memo":"Late","posted_on":"%s","account_1":"1010","debit_1":"1","account_2":"3000","credit_2":"1"}')$$, (date_trunc('month', now()) - interval '2 months')::date + 3), 'is closed');
select test.throws('only an Admin reopens a month', format($$select pg_temp.d('lg_fin', 'staff_do', 'ledger_period', '{"action":"reopen","month":"%s"}')$$, (date_trunc('month', now()) - interval '2 months')::date), 'Admin');
select pg_temp.d('lg_admin', 'staff_do', 'ledger_period', jsonb_build_object('action', 'reopen', 'month', (date_trunc('month', now()) - interval '2 months')::date));
select test.ok('Admin reopens it', not exists (select 1 from app.ledger_period where month = (date_trunc('month', now()) - interval '2 months')::date and closed_at is not null));
select test.throws('the month in progress cannot be closed', format($$select pg_temp.d('lg_fin', 'staff_do', 'ledger_period', '{"month":"%s"}')$$, app.today_toronto()), 'has ended');

-- 0059: the books run the @almash/ledger package, and every date is the business's own (Toronto), never the server's UTC
select test.eq('the package: the books are kept in CAD', app.ledger_currency(), 'CAD');
select test.eq('the package: base amounts stay as they are', app.ledger_base(1234, 'cad', app.today_toronto()), 1234::bigint);
select test.eq('a report without dates ends on the business day, not the UTC day', (app.ledger_report('{"view":"tb"}') ->> 'to')::date, app.today_toronto());
select test.eq('the package split keeps every cent', (select sum((e ->> 'cents')::bigint) from jsonb_array_elements(app.ledger_alloc(1001, '[{"a":"4000","cents":1},{"a":"2100","cents":1},{"a":"2000","cents":1}]'::jsonb, -1)) e), -1001::bigint);
select test.ok('the general ledger can name a seller a line is owed to', exists (select 1 from app.ledger_parties where id = test.id('l37-seller')));
create temp table l37_tz as select ((date_trunc('month', now() at time zone 'America/Toronto') - interval '3 months')::date + 8) as d;
insert into app.sale (id, code, title, offer_cents, status, seller_id) values (test.id('l37-tzsale'), 'BB-L37TZ1', 'Evening phone', 10000, 'final_offer_accepted', test.id('l37-seller'));
insert into app.payout (id, sale_id, seller_id, kind, amount_cents, method, status, sent_at) values (test.id('l37-tzpay'), test.id('l37-tzsale'), test.id('l37-seller'), 'payout', 10000, 'etransfer', 'sent',
  ((select d from l37_tz) + time '23:30') at time zone 'America/Toronto');
select test.eq('the test payout went out on the next day in UTC', (select (sent_at at time zone 'UTC')::date from app.payout where id = test.id('l37-tzpay')), (select d + 1 from l37_tz));
select app.ledger_sweep('{"no_statement": true}');
select test.eq('an evening payout is booked on its Toronto day', (select posted_on from app.journal where source_key = 'payout_sent:' || test.id('l37-tzpay')), (select d from l37_tz));
select test.eq('its event day is the Toronto day too', (select event_on from app.journal where source_key = 'payout_sent:' || test.id('l37-tzpay')), (select d from l37_tz));

-- the month's books by email, once
delete from app.ledger_period where month = (date_trunc('month', now() at time zone 'America/Toronto') - interval '1 month')::date;
select app.ledger_post('test:old', 'manual', (date_trunc('month', now()) - interval '1 month')::date, null, 'Old entry', '[{"a":"1010","cents":100},{"a":"3000","cents":-100}]');
select app.ledger_tick(); select app.ledger_tick();
select test.ok('Finance get the month''s books by email once', (select count(*) = 1 from app.notification_outbox where code = 'staff_ledger_statement' and to_address like 'lg_fin%'));
