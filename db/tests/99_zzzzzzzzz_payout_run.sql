-- 0184: partner statements (each earning once, carried, waiting, corrections, two people) and the weekly payout run
-- (one at a time, two people, a change after approval drops a row, each payment once, the books, the local admin).
-- Two sessions at once: payout_run_two_at_once.sh.
select test.suite('payout run');
select test.mk_staff('pr_fin', 'finance'), test.mk_staff('pr_fin2', 'finance'), test.mk_staff('pr_adm', 'admin'), test.mk_staff('pr_adm2', 'admin'), test.mk_staff('pr_ada', 'sales'), test.mk_staff('pr_int', 'intake');
create temp table keep as select key, value from app.setting where key in ('partner_min_payout_cents', 'partner_statement_day', 'payout_finance_limit_cents', 'payout_run_day', 'payout_run_on');
create temp table was as select on_ from app.payout_switch;
update app.setting set value = '2500' where key = 'partner_min_payout_cents';
update app.setting set value = '1' where key in ('partner_statement_day', 'payout_run_day');
update app.setting set value = '30000' where key = 'payout_finance_limit_cents';
update app.payout_switch set on_ = false where one;
create function pg_temp.by(p_who text, p_call text, p_name text, p jsonb default '{}') returns jsonb language sql as $$ select app.door(test.id('staff:pr_' || p_who), 'aal2', p_call, p_name, p) $$;
create function pg_temp.q(p_who text, p_call text, p_name text, p jsonb default '{}') returns text language sql as $$ select format('select app.door(%L, ''aal2'', %L, %L, %L)', test.id('staff:pr_' || p_who), p_call, p_name, p) $$;
create function pg_temp.bal(p_account text, p_party uuid) returns bigint language sql as $$ select coalesce(sum(debit_cents - credit_cents), 0)::bigint from app.journal_line where account_code = p_account and party_id = p_party $$;
create function pg_temp.last_month(p_day integer default 10) returns timestamptz language sql as $$ select (date_trunc('month', now() at time zone 'America/Toronto') - interval '1 month' + make_interval(days => p_day - 1, hours => 12)) at time zone 'America/Toronto' $$;
-- a sale with its signed bill of sale and a payout (fixture rows, the flow itself is tested in 99 loose ends)
create function pg_temp.sale(p_tag text, p_cents integer, p_paid boolean default false) returns uuid language plpgsql as $$
declare x uuid := test.id('pr:x:' || p_tag); v uuid := test.id('pr:s:' || p_tag);
begin
  insert into app.seller (id, email, name, id_verified_until, payout_method, payout_detail) values (x, p_tag || '@run.example.test', 'Robin ' || initcap(p_tag), now() + interval '1 year', 'etransfer', p_tag || '@run.example.test') on conflict do nothing;
  set local session_replication_role = replica;
  insert into app.sale (id, code, title, offer_cents, final_cents, status, seller_id, contact, token) values (v, 'BB-PRZ' || upper(p_tag), 'iPhone 15', p_cents, p_cents, case when p_paid then 'paid_out' else 'inspected' end, x, jsonb_build_object('email', p_tag || '@run.example.test'), md5(p_tag) || md5(p_tag || 'pr'));
  insert into app.agreement (sale_id, template_version, body, sha256, signer_name, declarations) values (v, 1, 'x', 'x', 'Robin ' || p_tag, '{}');
  set local session_replication_role = origin;
  insert into app.payout (id, sale_id, seller_id, amount_cents, method, status, sent_at, reference) values (test.id('pr:y:' || p_tag), v, x, p_cents, 'etransfer', case when p_paid then 'sent' else 'due' end, case when p_paid then now() end, case when p_paid then 'CA0' || p_tag end);
  return v;
end $$;
create function pg_temp.earn(p_partner text, p_tag text, p_cents integer, p_day integer default 10) returns void language sql as $$
  insert into app.partner_earning (id, partner_id, sale_id, cents, earned_at) values (test.id('pr:e:' || p_tag), test.id('pr:' || p_partner), pg_temp.sale(p_tag, 20000, true), p_cents, pg_temp.last_month(p_day)) $$;
create function pg_temp.st(p_partner text) returns uuid language sql as $$ select id from app.partner_statement where partner_id = test.id('pr:' || p_partner) and status <> 'void' order by month desc limit 1 $$;
create function pg_temp.got(p_id uuid) returns jsonb language sql as $$ select pg_temp.by('fin', 'staff_read', 'partner_statement_get', jsonb_build_object('id', p_id)) $$;
create function pg_temp.sum_of(p_id uuid) returns text language sql as $$ select concat_ws(' ', j ->> 'earned_cents', j ->> 'correction_cents', j ->> 'carried_cents', j ->> 'waiting_cents', j ->> 'net_cents', j ->> 'pay_cents', j ->> 'carried_out_cents') from pg_temp.got(p_id) j $$;

-- ------------------------------------------------ statements
insert into app.partner (id, name, slug, contact_email) values (test.id('pr:big'), 'Example Phone Repair', 'pr-big', 'big@partner.example.test'), (test.id('pr:low'), 'Example Corner Shop', 'pr-low', 'low@partner.example.test'), (test.id('pr:bare'), 'Example Kiosk', 'pr-bare', null), (test.id('pr:none'), 'Example Nobody', 'pr-none', 'none@partner.example.test');
select pg_temp.earn('big', 'bga', 2000), pg_temp.earn('big', 'bgb', 3000, 12), pg_temp.earn('big', 'bgc', 1500, 14), pg_temp.earn('low', 'lwa', 1000), pg_temp.earn('bare', 'bra', 6000);
update app.partner_earning set earned_at = now() where id = test.id('pr:e:bra');
update app.partner_earning set earned_at = pg_temp.last_month() where id = test.id('pr:e:bra');
-- the payment of one sale came back: nothing is paid on it yet
update app.payout set status = 'failed', fail_reason = 'Name does not match' where id = test.id('pr:y:bgc');
select app.partner_statement_tick();
select test.eq('each partner with something to pay or to carry gets one draft', (select count(*) from app.partner_statement where partner_id in (test.id('pr:big'), test.id('pr:low'), test.id('pr:bare'), test.id('pr:none')) and status = 'draft'), 3::bigint);
select (app.partner_statement_tick() ->> 'made')::integer as again \gset
select test.eq('the next day makes no second one', :again, 0);
select test.ok('Finance is told where they are', exists (select 1 from app.alert where code = 'staff_partner_statements' and staff_id = test.id('staff:pr_fin') and url = '/staff/partner-statements?view=open'));
select pg_temp.st('big') as big \gset
select pg_temp.st('low') as low \gset
select test.eq('the amount under way is shown and not counted', pg_temp.sum_of(:'big'), '5000 0 0 1500 5000 5000 0');
select test.ok('with the reason, and no name of a seller', (select (l ->> 'why') like 'The payment for this sale came back%' from jsonb_array_elements(pg_temp.got(:'big') -> 'lines') l where l ->> 'kind' = 'waiting') and (pg_temp.got(:'big') -> 'lines')::text not like '%Robin%');
select test.eq('under the minimum nothing is paid, it is carried', pg_temp.sum_of(:'low'), '1000 0 0 0 1000 0 1000');
-- corrections
select test.throws('a correction needs its reason', pg_temp.q('fin', 'staff_do', 'partner_correction_add', jsonb_build_object('partner_id', test.id('pr:big'), 'cents', -700, 'reason', 'x')), 'what it corrects');
select test.throws('and an amount', pg_temp.q('fin', 'staff_do', 'partner_correction_add', jsonb_build_object('partner_id', test.id('pr:big'), 'cents', 0, 'reason', 'Counted twice')), 'amount of the correction');
select test.throws('Sales makes none', pg_temp.q('ada', 'staff_do', 'partner_correction_add', jsonb_build_object('partner_id', test.id('pr:big'), 'cents', -700, 'reason', 'Counted twice')), 'Finance and administrators');
select pg_temp.by('adm2', 'staff_do', 'partner_correction_add', jsonb_build_object('partner_id', test.id('pr:big'), 'cents', 700, 'way', 'off', 'reason', 'A case was counted twice')) ->> 'id' as fix \gset
select test.eq('pressed twice it is one correction', pg_temp.by('adm2', 'staff_do', 'partner_correction_add', jsonb_build_object('partner_id', test.id('pr:big'), 'cents', 700, 'way', 'off', 'reason', 'A case was counted twice')) ->> 'repeat', 'true');
select test.eq('it is its own line, the earnings stay', pg_temp.sum_of(:'big') || ' ' || (select sum(cents) from app.partner_earning where partner_id = test.id('pr:big')), '5000 -700 0 1500 4300 4300 0 6500');
-- check, approve
select test.throws('an amount that moved is not checked', pg_temp.q('fin', 'staff_do', 'partner_statement_check', jsonb_build_object('id', :'big', 'net_cents', 5000)), 'changed while you had it open');
select test.throws('not approved before it is checked', pg_temp.q('adm', 'admin_do', 'partner_statement_approve', jsonb_build_object('id', :'big')), 'not waiting for approval');
select pg_temp.by('adm', 'staff_do', 'partner_statement_check', jsonb_build_object('id', :'big', 'net_cents', 4300));
select test.throws('who checked it does not approve it', pg_temp.q('adm', 'admin_do', 'partner_statement_approve', jsonb_build_object('id', :'big')), 'You checked this statement');
select test.throws('nor who made a correction on it', pg_temp.q('adm2', 'admin_do', 'partner_statement_approve', jsonb_build_object('id', :'big')), 'You made a correction');
select pg_temp.by('fin', 'staff_do', 'partner_statement_reopen', jsonb_build_object('id', :'big'));
select pg_temp.by('fin', 'staff_do', 'partner_statement_check', jsonb_build_object('id', :'big', 'net_cents', 4300));
select test.throws('Finance does not approve', pg_temp.q('fin2', 'admin_do', 'partner_statement_approve', jsonb_build_object('id', :'big')), 'administrators');
select test.throws('a checked statement takes no correction', pg_temp.q('fin', 'staff_do', 'partner_correction_add', jsonb_build_object('partner_id', test.id('pr:big'), 'cents', 100, 'reason', 'One more')), 'checked already');
select test.throws('a correction on a statement is not taken away', pg_temp.q('fin', 'staff_do', 'partner_correction_drop', jsonb_build_object('id', :'fix')), 'on a statement already');
update app.payout set status = 'failed', fail_reason = 'x' where id = test.id('pr:y:bga');
select test.throws('a sale that came undone stops the approval', pg_temp.q('adm', 'admin_do', 'partner_statement_approve', jsonb_build_object('id', :'big')), 'not settled any more');
update app.payout set status = 'sent', fail_reason = null where id = test.id('pr:y:bga');
select test.eq('not approved: the partner sees no statement and nobody is mailed', jsonb_array_length(app.partner_portal((select token from app.partner where id = test.id('pr:big'))) -> 'statements') || ' ' || (select count(*) from app.notification_outbox where to_address = 'big@partner.example.test' and code = 'partner_statement_ready'), '0 0');
select pg_temp.by('adm', 'admin_do', 'partner_statement_approve', jsonb_build_object('id', :'big')) as x \gset
select test.throws('approved once', pg_temp.q('adm', 'admin_do', 'partner_statement_approve', jsonb_build_object('id', :'big')), 'not waiting for approval');
select token as tok from app.partner where id = test.id('pr:big') \gset
select test.ok('the partner gets it by email, once', (select count(*) = 1 and bool_and(vars ->> 'amount' = '$43' and (vars ->> 'waits')::boolean and vars ->> 'waiting' = '$15') from app.notification_outbox where to_address = 'big@partner.example.test' and code = 'partner_statement_ready'));
select test.eq('their page shows it with every line', jsonb_array_length(app.partner_statement_page(:'tok', to_char(pg_temp.last_month(), 'YYYY-MM')) -> 'lines') || ' ' || (app.partner_portal(:'tok') #>> '{statements,0,pay_cents}'), '4 4300');
select test.ok('and no id, no sale code, no seller', app.partner_statement_page(:'tok', to_char(pg_temp.last_month(), 'YYYY-MM'))::text !~ '[0-9a-f]{8}-[0-9a-f]{4}-|BB-PRZ|Robin');
select test.ok('a wrong link or month shows nothing', app.partner_statement_page(repeat('0', 64), to_char(pg_temp.last_month(), 'YYYY-MM')) is null and app.partner_statement_page(:'tok', '2020-01') is null and app.partner_statement_page(:'tok', 'x') is null);
select test.throws('an approved statement does not change', format('update app.partner_statement set pay_cents = 1, carried_out_cents = net_cents - 1 where id = %L', :'big'), 'does not change');
select test.throws('nor its lines', format('update app.partner_statement_line set cents = 1 where statement_id = %L', :'big'), 'do not change');
select test.throws('and it is not deleted', format('delete from app.partner_statement where id = %L', :'big'), 'is kept');
select test.throws('an earning is on one statement only', format('insert into app.partner_statement_line (statement_id, kind, earning_id, label, happened, cents) values (%L, ''earning'', %L, ''x'', current_date, 2000)', :'low', test.id('pr:e:bga')), 'partner_statement_line_earning_once');
-- carried: last month's small amount goes to the next statement, once
select pg_temp.by('fin', 'staff_do', 'partner_statement_check', jsonb_build_object('id', :'low')), pg_temp.by('adm', 'admin_do', 'partner_statement_approve', jsonb_build_object('id', :'low'));
select test.ok('the partner reads that it is carried, and the minimum', (select not (vars ->> 'pays')::boolean and (vars ->> 'carries')::boolean and vars ->> 'carried' = '$10' and vars ->> 'minimum' = '$25' from app.notification_outbox where to_address = 'low@partner.example.test' and code = 'partner_statement_ready'));
insert into app.partner_statement (id, partner_id, month) values (test.id('pr:low2'), test.id('pr:low'), date_trunc('month', now() at time zone 'America/Toronto')::date);
select pg_temp.sale('lwb', 20000, true);
insert into app.partner_earning (id, partner_id, sale_id, cents) values (test.id('pr:e:lwb'), test.id('pr:low'), test.id('pr:s:lwb'), 2000);
select test.eq('the next one starts with what was carried', pg_temp.sum_of(test.id('pr:low2')), '2000 0 1000 0 3000 3000 0');
select pg_temp.by('fin', 'staff_do', 'partner_statement_check', jsonb_build_object('id', test.id('pr:low2')));
select test.throws('a statement whose amount moved on is not voided', pg_temp.q('adm', 'admin_do', 'partner_statement_void', jsonb_build_object('id', :'low', 'reason', 'A mistake')), 'a later one carries');
select pg_temp.by('adm', 'admin_do', 'partner_statement_approve', jsonb_build_object('id', test.id('pr:low2')));
-- void and again
select pg_temp.st('bare') as bare \gset
select pg_temp.by('fin', 'staff_do', 'partner_statement_check', jsonb_build_object('id', :'bare')), pg_temp.by('adm', 'admin_do', 'partner_statement_approve', jsonb_build_object('id', :'bare'));
select test.throws('a void needs a reason', pg_temp.q('adm', 'admin_do', 'partner_statement_void', jsonb_build_object('id', :'bare')), 'why it is void');
select pg_temp.by('adm', 'admin_do', 'partner_statement_void', jsonb_build_object('id', :'bare', 'reason', 'The wrong month'));
select test.ok('a void statement gives its lines to a new draft', pg_temp.st('bare') <> :'bare' and pg_temp.sum_of(pg_temp.st('bare')) = '6000 0 0 0 6000 6000 0');
select pg_temp.st('bare') as bare \gset
select pg_temp.by('fin', 'staff_do', 'partner_statement_check', jsonb_build_object('id', :'bare')), pg_temp.by('adm', 'admin_do', 'partner_statement_approve', jsonb_build_object('id', :'bare'));
update app.partner set active = false where id = test.id('pr:low');
select test.eq('nothing is held back from a partner who stopped', app.partner_statement_min(test.id('pr:low')), 0);
update app.partner set active = true where id = test.id('pr:low');
-- a sale that comes back after the approval: the statement waits, here, in the run and on Growth
update app.payout set status = 'failed' where sale_id = test.id('pr:s:lwb') and status = 'sent';
select test.ok('the statement says what it waits for', app.partner_statement_wait(test.id('pr:low2')) like '%came back and is not settled yet%');
select test.ok('the run does not take it', (select blockers[array_length(blockers, 1)] like '%came back%' from app.payout_run_due() where ref = test.id('pr:low2')));
select test.throws('nor is it paid by hand', pg_temp.q('adm', 'admin_do', 'partner_pay', jsonb_build_object('id', test.id('pr:low'), 'reference', 'ET-2')), 'Not paid');
update app.payout set status = 'sent' where sale_id = test.id('pr:s:lwb') and status = 'failed';
select test.eq('settled again, nothing is in the way', app.partner_statement_wait(test.id('pr:low2')), null);
select test.throws('there is nothing to pay without an approved statement', pg_temp.q('adm', 'admin_do', 'partner_pay', jsonb_build_object('id', test.id('pr:none'), 'reference', 'ET-1')), 'approved statement');

-- ------------------------------------------------ the run
-- staff commission of a month that is locked
select pg_temp.sale('cma', 20000, true);
delete from app.commission where sale_id = test.id('pr:s:cma');
insert into app.commission (staff_id, sale_id, month, devices, cents, kind) values (test.id('staff:pr_ada'), test.id('pr:s:cma'), (date_trunc('month', now()) - interval '7 months')::date, 10, 0, 'earned');
select pg_temp.by('adm', 'admin_do', 'commission_lock', jsonb_build_object('month', (date_trunc('month', now()) - interval '7 months')::date));
select test.eq('a locked month is owed as its statement said', (select cents || ' ' || per_device_cents from app.commission_due where staff_id = test.id('staff:pr_ada')), '2000 200');
select pg_temp.sale('sma', 20000), pg_temp.sale('lrg', 45000), pg_temp.sale('blk', 15000), pg_temp.sale('nam', 12000), pg_temp.sale('tip', 14000), pg_temp.sale('out', 11000), pg_temp.sale('adm', 10000), pg_temp.sale('dir', 9000);
delete from app.agreement where false; update app.seller set id_verified_until = null where id = test.id('pr:x:blk');
create function pg_temp.run() returns uuid language sql as $$ select id from app.payout_run where status <> 'done' $$;
create function pg_temp.row_(p_tag text) returns uuid language sql as $$ select r.id from app.payout_run_row r join app.payout_run u on u.id = r.run_id where coalesce(r.payout_id, r.statement_id, r.staff_id) in (test.id('pr:y:' || p_tag), test.id('staff:pr_' || p_tag), (select s.id from app.partner_statement s where s.partner_id = test.id('pr:' || p_tag) and s.status = 'approved' and s.pay_cents > 0)) order by u.made_at desc limit 1 $$;
create function pg_temp.at(p_tag text) returns text language sql as $$ select state || coalesce(': ' || why, '') from app.payout_run_row where id = pg_temp.row_(p_tag) $$;
-- payouts other tests left behind stay out of the way
create function pg_temp.only_mine() returns void language sql as $$
  update app.payout_run_row r set state = 'out', why = 'left by another test', by_id = test.id('staff:pr_fin') where run_id = pg_temp.run() and state = 'in' and not exists (select 1 from app.payout y join app.seller x on x.id = y.seller_id where y.id = r.payout_id and x.email like '%@run.example.test') and r.who not like 'Example %' and r.staff_id is distinct from test.id('staff:pr_ada') $$;
select test.throws('Sales opens no run', pg_temp.q('ada', 'staff_read', 'payout_run_view'), 'Finance and administrators');
select test.throws('nor Intake', pg_temp.q('int', 'staff_do', 'payout_run_start'), 'Finance and administrators');
update app.payout_run set status = 'done', done_at = now(), week = week - 70 where true;
select test.eq('the week''s run is collected by itself', app.payout_run_tick() ->> 'made', '1');
select test.eq('once', app.payout_run_tick() ->> 'made', '0');
select test.ok('Finance is told, with the exact run', exists (select 1 from app.alert where code = 'staff_payout_run' and staff_id = test.id('staff:pr_fin') and url = '/staff/payout-run?run=' || pg_temp.run()));
select pg_temp.only_mine();
select pg_temp.run() as run \gset
select test.eq('it holds sellers, partners and staff', (select string_agg(kind || ' ' || n, ', ' order by kind) from (select kind, count(*) n from app.payout_run_row where run_id = :'run' and state = 'in' group by kind) k), 'partner 3, seller 9, staff 1');
select test.ok('a row says why it is due and what is in its way', (select (r -> 'reasons')::text like '%BB-PRZBLK%' and (r -> 'blockers')::text like '%ID is not approved%' from jsonb_array_elements(pg_temp.by('fin', 'staff_read', 'payout_run_view') #> '{run,rows}') r where r ->> 'id' = pg_temp.row_('blk')::text));
select test.throws('there is one run at a time', $$insert into app.payout_run (week) values (current_date)$$, 'payout_run_one');
select test.throws('a row is left out with a reason', pg_temp.q('fin', 'staff_do', 'payout_run_out', jsonb_build_object('id', pg_temp.row_('out'))), 'why it is left out');
select pg_temp.by('fin', 'staff_do', 'payout_run_out', jsonb_build_object('id', pg_temp.row_('out'), 'reason', 'The seller asked to wait'));
select pg_temp.by('fin', 'staff_do', 'payout_run_start');
select test.eq('collected again, it stays out', pg_temp.at('out'), 'out: The seller asked to wait');
select test.throws('nothing is paid before the approval', pg_temp.q('fin', 'staff_do', 'payout_run_pay', jsonb_build_object('id', pg_temp.row_('sma'), 'reference', 'CA1000')), 'not approved yet');
-- an Admin prepared this one on Payouts
select pg_temp.by('adm', 'staff_do', 'payout_prepare', jsonb_build_object('id', test.id('pr:y:adm')));
update app.seller set payout_detail = 'new@run.example.test' where id = test.id('pr:x:nam');
select test.throws('what changed since it was collected is looked at first', pg_temp.q('fin', 'staff_do', 'payout_run_prepare', jsonb_build_object('id', :'run')), 'Press Collect again');
select pg_temp.by('fin', 'staff_do', 'payout_run_start');
select pg_temp.by('fin', 'staff_do', 'payout_run_prepare', jsonb_build_object('id', :'run'));
select test.eq('a blocked row waits for the next run', pg_temp.at('blk'), 'out: The seller''s ID is not approved');
select test.eq('a partner without an address too', pg_temp.at('bare'), 'out: This partner has no email address to pay to');
select test.eq('each payout is prepared the usual way', (select status || needs_approval || (prepared_by = test.id('staff:pr_fin')) from app.payout where id = test.id('pr:y:lrg')), 'readytruetrue');
select test.throws('Finance does not approve the run', pg_temp.q('fin2', 'staff_do', 'payout_run_approve', jsonb_build_object('id', :'run')), 'approved by an Admin');
update app.payout_run set prepared_by = test.id('staff:pr_adm') where id = :'run';
select test.throws('nor who prepared it', pg_temp.q('adm', 'staff_do', 'payout_run_approve', jsonb_build_object('id', :'run')), 'You prepared this run');
update app.payout_run set prepared_by = test.id('staff:pr_fin') where id = :'run';
select test.throws('the table refuses it too', format('update app.payout_run set approved_by = prepared_by where id = %L', :'run'), 'check constraint');
-- the local admin
select app.local_admin_used(true, 'pr') as la \gset
select test.throws('the local admin sign-in does no ' || n, format($$select app.door(%L, 'aal2', %L, %L, '{}')$$, :'la', c, n), 'does not move money')
  from (values ('staff_do', 'payout_run_start'), ('staff_do', 'payout_run_prepare'), ('staff_do', 'payout_run_approve'), ('staff_do', 'payout_run_pay'), ('staff_do', 'partner_statement_check'), ('admin_do', 'partner_statement_approve'), ('admin_do', 'partner_statement_void'), ('staff_do', 'partner_correction_add')) x(c, n);
select set_config('app.staff_id', :'la', false);
select test.throws('and the tables refuse it', format('update app.payout_run set status = ''approved'' where id = %L', :'run'), 'does not move money');
select test.throws('a statement is not paid by it', format('update app.partner_statement set paid_at = now() where id = %L', :'big'), 'does not move money');
select test.throws('nor a commission', format('update app.commission_due set paid_at = now() where staff_id = %L', test.id('staff:pr_ada')), 'does not move money');
select set_config('app.staff_id', '', false);
-- changed between the two people
select pg_temp.by('fin', 'staff_do', 'payout_fail', jsonb_build_object('id', test.id('pr:y:dir'), 'reason', 'Wrong person'));
select pg_temp.by('adm', 'staff_do', 'payout_run_approve', jsonb_build_object('id', :'run')) ->> 'said' as said \gset
select test.ok('one approval, and it says what dropped out', :'said' like '% approved, 2 dropped out.');
select test.eq('the payout that started over is out', pg_temp.at('dir'), 'dropped: The payout started over after it was prepared');
select test.eq('and the one the approver prepared', pg_temp.at('adm'), 'dropped: The person who approves the run prepared this payout');
select test.eq('the large payout has its own approval', (select status || (approved_by = test.id('staff:pr_adm')) from app.payout where id = test.id('pr:y:lrg')), 'approvedtrue');
select test.ok('with the switch off nothing is sent and nothing is on Airwallex', not exists (select 1 from app.payout_run_row r join app.payout y on y.id = r.payout_id where r.run_id = :'run' and (y.status = 'sent' or y.awx_queued_at is not null)));
select test.throws('approved once', pg_temp.q('adm2', 'staff_do', 'payout_run_approve', jsonb_build_object('id', :'run')), 'not waiting for approval');
-- changed after the approval
select app.seller_name_save(test.id('pr:x:nam'), 'Robin Other');
select test.ok('another name drops the row out, and the payout starts over', pg_temp.at('nam') like 'dropped: %' and (select status from app.payout where id = test.id('pr:y:nam')) = 'due');
select test.ok('Finance is told at once', exists (select 1 from app.alert where code = 'staff_payout_run' and tier = 'urgent' and staff_id = test.id('staff:pr_fin') and title like 'A payment dropped out%'));
insert into app.sale_note (sale_id, body) values (test.id('pr:s:tip'), 'x');
update app.payout set amount_cents = 13000 where id = test.id('pr:y:tip');
select test.eq('another amount too', pg_temp.at('tip'), 'dropped: The amount or the person changed after the approval');
select test.throws('a row that dropped out is not paid', pg_temp.q('fin', 'staff_do', 'payout_run_pay', jsonb_build_object('id', pg_temp.row_('tip'), 'reference', 'CA1001')), 'not in the run any more');
select pg_temp.row_('low') as lowrow \gset
update app.partner set contact_email = 'other@partner.example.test' where id = test.id('pr:low');
select test.ok('a partner''s new address as well', (select state || why from app.payout_run_row where id = :'lowrow') like 'droppedThe name or where the money goes changed%');
-- paid
select test.throws('a payment needs its reference', pg_temp.q('fin', 'staff_do', 'payout_run_pay', jsonb_build_object('id', pg_temp.row_('sma'))), 'reference is required');
select pg_temp.by('fin', 'staff_do', 'payout_run_pay', jsonb_build_object('id', pg_temp.row_('sma'), 'reference', 'CA1002'));
select test.ok('paid as by hand: recorded, the seller told, the sale paid out', (select status = 'sent' and reference = 'CA1002' and sent_by = test.id('staff:pr_fin') from app.payout where id = test.id('pr:y:sma')) and (select status = 'paid_out' from app.sale where id = test.id('pr:s:sma')) and exists (select 1 from app.notification_outbox where code = 'payout_sent' and to_address = 'sma@run.example.test'));
select test.throws('not twice', pg_temp.q('fin2', 'staff_do', 'payout_run_pay', jsonb_build_object('id', pg_temp.row_('sma'), 'reference', 'CA1003')), 'paid already, reference CA1002');
select test.throws('and not on Payouts either', pg_temp.q('fin', 'staff_do', 'payout_send', jsonb_build_object('id', test.id('pr:y:sma'), 'reference', 'CA1003')), 'Prepare this payout first');
select pg_temp.by('fin', 'staff_do', 'payout_send', jsonb_build_object('id', test.id('pr:y:lrg'), 'reference', 'CA1004'));
select test.eq('paid on Payouts, it is ticked off here', (select state || ' ' || reference from app.payout_run_row where id = pg_temp.row_('lrg')), 'paid CA1004');
select pg_temp.row_('big') as bigrow \gset
select pg_temp.by('fin', 'staff_do', 'payout_run_pay', jsonb_build_object('id', :'bigrow', 'reference', 'CA1005'));
select test.ok('a partner is paid what the statement says, the waiting one stays open', (select paid_ref = 'CA1005' from app.partner_statement where id = :'big') and (select count(*) filter (where paid_at is not null) = 2 and count(*) filter (where paid_at is null) = 1 from app.partner_earning where partner_id = test.id('pr:big')));
select test.eq('their page says paid and what is still owed', app.partner_portal(:'tok') ->> 'paid_cents' || ' ' || (app.partner_portal(:'tok') ->> 'owed_cents'), '4300 1500');
select test.throws('the same statement is not paid again', pg_temp.q('adm', 'admin_do', 'partner_pay', jsonb_build_object('id', test.id('pr:big'), 'reference', 'CA1006')), 'Nothing is owed');
select test.eq('the run goes on while a row waits', (select status from app.payout_run where id = :'run'), 'approved');
select pg_temp.by('fin', 'staff_do', 'payout_run_pay', jsonb_build_object('id', pg_temp.row_('bgc'), 'reference', 'CA1010'));
update app.staff set role = 'finance' where id = test.id('staff:pr_ada');
select test.throws('nobody records their own commission as paid', pg_temp.q('ada', 'staff_do', 'payout_run_pay', jsonb_build_object('id', pg_temp.row_('ada'), 'reference', 'CA1007')), 'your own commission');
update app.staff set role = 'sales' where id = test.id('staff:pr_ada');
select pg_temp.by('fin', 'staff_do', 'payout_run_pay', jsonb_build_object('id', pg_temp.row_('ada'), 'reference', 'CA1007'));
select test.eq('the last payment ends it', (select status from app.payout_run where id = :'run'), 'done');
select test.ok('the commission is paid, and the person sees it', pg_temp.by('ada', 'staff_read', 'commissions_view', jsonb_build_object('month', (date_trunc('month', now()) - interval '7 months')::date)) #>> array['paid', test.id('staff:pr_ada')::text, 'paid_at'] is not null);
select test.throws('a paid commission does not change', format('update app.commission_due set cents = 1 where staff_id = %L', test.id('staff:pr_ada')), 'does not change');
-- it came back
select pg_temp.by('fin', 'staff_do', 'payout_fail', jsonb_build_object('id', test.id('pr:y:sma'), 'reason', 'The email does not exist'));
select test.eq('a payment that came back is shown on its run', pg_temp.at('sma'), 'dropped: It came back: The email does not exist');

-- the carried statement: one payment for both months
update app.partner set contact_email = 'low@partner.example.test' where id = test.id('pr:low');
select pg_temp.by('adm', 'admin_do', 'partner_pay', jsonb_build_object('id', test.id('pr:low'), 'reference', 'CA1008'));
select test.eq('what was carried is paid with it', (select string_agg(cents || coalesce(' ' || paid_ref, ' open'), ', ' order by cents) from app.partner_earning where partner_id = test.id('pr:low')), '1000 CA1008, 2000 CA1008');

-- the books
select app.ledger_sweep('{"no_statement": true, "limit": 100000}');
select test.eq('the books owe each partner what the page says', concat_ws(' ', pg_temp.bal('2300', test.id('pr:big')), pg_temp.bal('2300', test.id('pr:low')), pg_temp.bal('2300', test.id('pr:bare'))), '-1500 0 -6000');
select test.eq('and the commission is settled', concat_ws(' ', pg_temp.bal('2210', test.id('staff:pr_ada')), (select sum(debit_cents) from app.journal j join app.journal_line l on l.journal_id = j.id where j.ref = 'CA1007')), '0 2000');
select test.ok('the company statement counts the correction', (select (x ->> 'cents')::integer from jsonb_array_elements(app.statement_lines(date_trunc('month', now() at time zone 'America/Toronto')::date) -> 'lines') x where x ->> 'gl' = '6010') = (select coalesce(sum(cents), 0) from (select cents, paid_at from app.partner_earning union all select cents, paid_at from app.partner_correction) z where date_trunc('month', paid_at at time zone 'America/Toronto') = date_trunc('month', now() at time zone 'America/Toronto')));

-- ------------------------------------------------ with Airwallex on
update app.payout_switch set on_ = true where one;
select app.seller_bank_save(test.id('pr:x:sma'), '{"account_holder":"Robin Sma","institution_no":"001","transit_no":"12345","account_no":"enc:v1:pr","account_last4":"4321"}');
select pg_temp.by('adm2', 'admin_do', 'payout_bank_verify', jsonb_build_object('id', (select id from app.payout_bank where party_id = test.id('pr:x:sma') and is_current)));
select pg_temp.by('fin', 'staff_do', 'payout_run_start') ->> 'id' as run2 \gset
select pg_temp.only_mine();
select pg_temp.by('fin', 'staff_do', 'payout_run_prepare', jsonb_build_object('id', :'run2')), pg_temp.by('adm', 'staff_do', 'payout_run_approve', jsonb_build_object('id', :'run2'));
select test.ok('a verified bank account goes on Airwallex by the usual way, the others wait for a hand', (select awx_queued_by = test.id('staff:pr_adm') and status = 'ready' from app.payout where id = test.id('pr:y:sma')) and (select awx_queued_at is null and status = 'ready' from app.payout where id = test.id('pr:y:tip')));
select test.throws('what Airwallex has is not ticked off by hand', pg_temp.q('fin', 'staff_do', 'payout_run_pay', jsonb_build_object('id', pg_temp.row_('sma'), 'reference', 'CA1009')), 'through Airwallex');
select test.throws('nor ends the run', pg_temp.q('fin', 'staff_do', 'payout_run_close', jsonb_build_object('id', :'run2', 'reason', 'Enough for today')), 'Airwallex still has');
select (app.payout_awx_claim(test.id('pr:y:sma')) ->> 'ok')::boolean as claimed \gset
select app.payout_awx_result(test.id('pr:y:sma'), '{"transfer_id":"tr-pr-1"}'), app.payout_awx_result(test.id('pr:y:sma'), '{"status":"PAID"}');
select test.eq('Airwallex paid it: ticked off by itself', :'claimed' || ' ' || (select state || ' ' || reference from app.payout_run_row where id = pg_temp.row_('sma')), 't paid Airwallex tr-pr-1');
-- a bank account that changes after the approval
select app.seller_bank_save(test.id('pr:x:tip'), '{"account_holder":"Robin Tip","institution_no":"001","transit_no":"12345","account_no":"enc:v1:pr2","account_last4":"4322"}');
select test.ok('a new bank account drops the row out', pg_temp.at('tip') like 'dropped: %');
select pg_temp.by('fin', 'staff_do', 'payout_run_close', jsonb_build_object('id', :'run2', 'reason', 'Enough for today'));
select test.ok('a run that is ended says so on each row', (select status || ' ' || close_reason from app.payout_run where id = :'run2') = 'done Enough for today' and not exists (select 1 from app.payout_run_row where run_id = :'run2' and state = 'in'));
select test.eq('every payment of every run was made once', (select count(*) from (select reference from app.payout_run_row where state = 'paid' group by reference having count(*) > 1) d), 0::bigint);
select test.ok('the audit log has each step', (select count(distinct action) from app.audit_log where action in ('payout_run_start', 'payout_run_out', 'payout_run_prepare', 'payout_run_approve', 'payout_run_dropped', 'payout_run_close', 'partner_statement_check', 'partner_statement_approve', 'partner_statement_paid', 'partner_statement_void', 'commission_paid', 'partner_correction_add')) = 12);
set role anon;
select test.throws('a browser reads none of it', 'select 1 from app.payout_run_row', 'permission denied');
reset role;
update app.setting s set value = k.value from keep k where k.key = s.key;
update app.payout_switch set on_ = (select on_ from was) where one;
update app.notification_outbox set status = 'suppressed' where status = 'queued' and (to_address like '%@run.example.test' or to_address like '%@partner.example.test' or code in ('staff_payout_run', 'staff_partner_statements'));
