-- Release 4, part 2: commissions, KPIs, the company statement and expenses, the assistant's context, seller rewards.
select test.suite('staff money and rewards');
select test.mk_staff('sm_admin', 'admin'); select test.mk_staff('sm_sales', 'sales'); select test.mk_staff('sm_sales2', 'sales'); select test.mk_staff('sm_fin', 'finance'); select test.mk_staff('sm_intake', 'intake');
create function pg_temp.d(p_who text, p_call text, p_name text, p jsonb default '{}') returns jsonb language sql as $$ select app.door(test.id('staff:' || p_who), 'aal2', p_call, p_name, p) $$;

-- commissions
insert into app.seller (id, email, name) values (test.id('sm-seller'), 'loyal@example.test', 'Casey Example');
insert into app.sale (id, code, title, offer_cents, status, owner_id, seller_id) values (test.id('sm-sale'), 'BB-SM0001', 'Two iPhones', 50000, 'final_offer_accepted', test.id('staff:sm_sales'), test.id('sm-seller'));
insert into app.sale_device (sale_id, n, model_name, quoted_condition, unit_cents, final_unit_cents) values (test.id('sm-sale'), 1, 'iPhone 13', 'good', 25000, 25000), (test.id('sm-sale'), 2, 'iPhone 13', 'good', 25000, 25000);
update app.sale set status = 'paid_out', paid_at = now() where id = test.id('sm-sale');
select test.ok('a paid sale earns its owner a commission per device', (select devices = 2 and kind = 'earned' from app.commission where sale_id = test.id('sm-sale'))
  and (select cents = 400 from app.commission_rows(date_trunc('month', now() at time zone 'America/Toronto')::date) where staff_id = test.id('staff:sm_sales')));
select test.ok('Sales sees their own month, and only their own', (select count(*) = 1 from jsonb_array_elements(pg_temp.d('sm_sales', 'staff_read', 'commissions_view') -> 'rows')) and jsonb_array_length(pg_temp.d('sm_sales2', 'staff_read', 'commissions_view') -> 'rows') = 0);
select test.throws('Intake cannot see commissions', $$select pg_temp.d('sm_intake', 'staff_read', 'commissions_view')$$, 'Sales and administrators');
insert into app.payout (sale_id, seller_id, kind, amount_cents, method, status, sent_at) values (test.id('sm-sale'), test.id('sm-seller'), 'payout', 50000, 'etransfer', 'sent', now());
insert into app.payout (sale_id, seller_id, kind, amount_cents, method, status, sent_at) values (test.id('sm-sale'), test.id('sm-seller'), 'correction', -25000, 'etransfer', 'sent', now());
select test.ok('a payout corrected down by half takes half the commission back', (select cents = -200 and kind = 'taken_back' from app.commission where sale_id = test.id('sm-sale') and kind = 'taken_back'));
select test.ok('the month shows what came off', (select cents = 200 and taken_back = -200 from app.commission_rows(date_trunc('month', now() at time zone 'America/Toronto')::date) where staff_id = test.id('staff:sm_sales')));
select test.throws('only a month that has ended can be locked', format($$select pg_temp.d('sm_admin', 'admin_do', 'commission_lock', '{"month":"%s"}')$$, date_trunc('month', now())::date), 'has ended');
insert into app.sale (id, code, title, offer_cents, status) values (test.id('sm-old'), 'BB-SM0009', 'Old lot', 10000, 'paid_out');
insert into app.commission (staff_id, sale_id, month, devices, cents, kind) values (test.id('staff:sm_sales2'), test.id('sm-old'), (date_trunc('month', now()) - interval '1 month')::date, 60, 0, 'earned');
select pg_temp.d('sm_admin', 'admin_do', 'commission_lock', jsonb_build_object('month', (date_trunc('month', now()) - interval '1 month')::date));
select test.ok('the tier for 60 devices sets the rate for all of them', (select per_device = 300 and cents = 18000 from app.commission_rows((date_trunc('month', now()) - interval '1 month')::date) where staff_id = test.id('staff:sm_sales2')));
select test.ok('locking sends each person their statement', exists (select 1 from app.notification_outbox where code = 'staff_commission_statement' and vars ->> 'amount' = '$180'));

-- KPIs and working mode
select pg_temp.d('sm_sales', 'staff_do', 'staff_mode_set', '{"mode":"remote"}');
select test.ok('a person sets their mode for the day', pg_temp.d('sm_sales', 'staff_read', 'scorecard') ->> 'mode_today' = 'remote');
select test.ok('the scorecard shows the role''s measures with targets', (select count(*) = 4 from jsonb_array_elements(pg_temp.d('sm_sales', 'staff_read', 'scorecard') -> 'rows')));
select test.ok('Sales cannot read another person''s scorecard', pg_temp.d('sm_sales', 'staff_read', 'scorecard', jsonb_build_object('staff_id', test.id('staff:sm_fin'))) ->> 'role' = 'sales');
select test.ok('Admin sees the board for every role', (select count(*) >= 4 from jsonb_array_elements(pg_temp.d('sm_admin', 'admin_read', 'kpi_board') -> 'people')));
select test.throws('a target is a number', $$select pg_temp.d('sm_admin', 'admin_do', 'kpi_target_set', '{"kpi":"sales_won_pct","target":"lots"}')$$, 'is a number');

-- expenses and the statement
select test.throws('Sales cannot add expenses', $$select pg_temp.d('sm_sales', 'staff_do', 'expense_add', '{}')$$, 'Finance and administrators');
select pg_temp.d('sm_fin', 'staff_do', 'expense_add', jsonb_build_object('spent_on', (now() at time zone 'America/Toronto')::date, 'category', 'shipping', 'amount_cents', '4550', 'vendor', 'Courier', 'note', 'Labels for the week'));
select test.throws('an expense needs a date not in the future', format($$select pg_temp.d('sm_fin', 'staff_do', 'expense_add', '{"spent_on":"%s","category":"other","amount_cents":"100","vendor":"Shop"}')$$, (now() at time zone 'America/Toronto')::date + 2), 'not in the future');
select test.ok('the statement lists the expense under its ledger account', (select bool_or(x ->> 'gl' = '5100' and (x ->> 'cents')::integer = 4550) from jsonb_array_elements(app.statement_lines(date_trunc('month', now() at time zone 'America/Toronto')::date) -> 'lines') x));
select test.ok('a draft for last month is built once, with a To do and an alert', (app.statement_draft_job() ->> 'built')::boolean and not (app.statement_draft_job() ->> 'built')::boolean);
select pg_temp.d('sm_admin', 'admin_do', 'statement_finalise', jsonb_build_object('month', (date_trunc('month', now() at time zone 'America/Toronto') - interval '1 month')::date));
select test.throws('a final month takes no new expenses', format($$select pg_temp.d('sm_fin', 'staff_do', 'expense_add', '{"spent_on":"%s","category":"other","amount_cents":"100","vendor":"Shop"}')$$, (date_trunc('month', now() at time zone 'America/Toronto') - interval '1 month')::date + 2), 'is final');

-- the assistant's context follows the role
select test.ok('Sales gets the staff guides only', (select bool_and(g ->> 'portal' = 'staff') from jsonb_array_elements(app.assistant_context(test.id('staff:sm_sales')) -> 'guides') g));

-- rewards
insert into app.sale (id, code, title, offer_cents, status, seller_id, paid_at) values (test.id('sm-sale2'), 'BB-SM0002', 'Six phones', 90000, 'paid_out', test.id('sm-seller'), now() - interval '10 days');
insert into app.sale_device (sale_id, n, model_name, quoted_condition, unit_cents) select test.id('sm-sale2'), g, 'Pixel 7', 'good', 15000 from generate_series(1, 6) g;
update app.seller set birth_md = to_char(now() at time zone 'America/Toronto', 'MM-DD') where id = test.id('sm-seller');
select app.rewards_tick();
select test.ok('six devices in two years reach Platinum, with an email', (select reward_tier = 'platinum' from app.seller where id = test.id('sm-seller')) and exists (select 1 from app.notification_outbox where code = 'rewards_tier_up' and to_address = 'loyal@example.test'));
select test.ok('Platinum gets the birthday bonus as a code for their address', exists (select 1 from app.reward_given g join app.bonus_code b on b.code = g.code where g.seller_id = test.id('sm-seller') and g.kind = 'birthday' and b.cents = 1000 and b.email = 'loyal@example.test'));
select app.rewards_tick();
select test.ok('once a year only', (select count(*) = 1 from app.reward_given where seller_id = test.id('sm-seller') and kind = 'birthday'));
insert into app.seller (id, email, name, birth_md) values (test.id('sm-gold'), 'gold@example.test', 'Jamie Example', to_char(now() at time zone 'America/Toronto', 'MM-DD'));
insert into app.sale (id, code, title, offer_cents, status, seller_id, paid_at) values (test.id('sm-sale3'), 'BB-SM0003', 'Three tablets', 30000, 'paid_out', test.id('sm-gold'), now());
insert into app.sale_device (sale_id, n, model_name, quoted_condition, unit_cents) select test.id('sm-sale3'), g, 'iPad 9', 'good', 10000 from generate_series(1, 3) g;
select app.rewards_tick();
select test.ok('Gold, below the top two tiers, gets no birthday bonus', (select reward_tier = 'gold' from app.seller where id = test.id('sm-gold')) and not exists (select 1 from app.reward_given where seller_id = test.id('sm-gold') and kind = 'birthday'));
select test.ok('the account shows the tier, the next one and the codes', (select r ->> 'label' = 'Platinum' and r -> 'next' ->> 'label' = 'Diamond' and jsonb_array_length(r -> 'codes') = 1 from app.seller_rewards(test.id('sm-seller')) r));
select test.throws('a birthday is saved once by the seller', format($$select app.seller_birthday_set('%s', '01-15')$$, test.id('sm-seller')), 'already saved');
