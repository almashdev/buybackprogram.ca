-- BuyBack keeps its own books (owner rule 2026-11-15: no Xero or QuickBooks). A double-entry ledger with a Canadian
-- chart of accounts; journal entries that always balance (checked at commit) and are never changed or removed (a
-- mistake is fixed by a reversing entry); an idempotent sweep that posts every money event once (a unique source key):
-- a payout falling due (the device into inventory, any bonus as an expense, owed to the seller), the payout sent and
-- its e-Transfer fee, a payout that failed after sending or was voided, corrections after payout (money out or back),
-- shop sales (income and GST/HST, and the cost of the device sold out of inventory), referral partner commissions
-- earned and paid, Sales commissions when the month is locked, and expenses with their GST/HST. Finance and Admin read
-- the trial balance, P&L, balance sheet, general ledger, the GST/HST return with the CRA lines and payouts owed; write
-- and reverse manual entries (each in the audit log); close months (Admin reopens); download any view as CSV or PDF;
-- Finance get the month's books by email. Existing money is posted now (the backfill).
-- From Ajar 0058_ledger and its CleanGuys port (0048): the same design (ledger_post, ledger_sweep, the reports, the
-- period lock); the parts are BuyBack's: device inventory, seller payouts payable, shop sales, commissions. BuyBack has
-- no tips: a seller is paid by us and no staff member serves them in person (couriers are outside companies).

create or replace function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

insert into app.setting (key, value, label, grp, is_public) values
  ('ledger_on', 'true', 'Post every money event to the books (within five minutes, once)', 'accounting', false),
  ('ledger_hst_bps', '1300', 'GST/HST rate in the shop price, in hundredths of a percent (1300 is 13 percent)', 'accounting', false),
  ('ledger_payout_fee_cents', '150', 'Bank fee booked on each e-Transfer payout sent, in cents', 'accounting', false),
  ('ledger_statement_on', 'true', 'Email Finance the month''s books on the 1st', 'accounting', false);

-- ------------------------------------------------------------------ chart of accounts (Canadian defaults)
create table app.ledger_account (
  code     text primary key check (code ~ '^[0-9]{4}$'),
  name     text not null check (length(name) between 2 and 80),
  type     text not null check (type in ('asset', 'liability', 'equity', 'revenue', 'expense')),
  cra_line text check (cra_line ~ '^[0-9]{3}$'),
  note     text check (length(note) <= 300),
  active   boolean not null default true
);
insert into app.ledger_account (code, name, type, cra_line, note) values
  ('1010', 'Bank account', 'asset', null, 'E-transfer payouts out, shop sales in, expenses paid from the bank'),
  ('1020', 'Cash on hand', 'asset', null, 'Cash payouts for walk-in sales and cash expenses'),
  ('1200', 'Device inventory', 'asset', null, 'Devices bought at what we paid, until sold'),
  ('1300', 'GST/HST paid on purchases (ITCs)', 'asset', '106', 'Input tax credits from expenses'),
  ('2000', 'Seller payouts payable', 'liability', null, 'Payouts due to sellers and not sent yet'),
  ('2100', 'GST/HST payable', 'liability', '103', 'Tax collected on shop sales'),
  ('2210', 'Sales commissions payable', 'liability', null, 'Commissions of locked months, paid with pay'),
  ('2300', 'Partner commissions payable', 'liability', null, 'Referral partner commissions earned and not paid yet'),
  ('3000', 'Owner''s equity', 'equity', null, null),
  ('3100', 'Retained earnings', 'equity', null, 'Profit of closed years'),
  ('4000', 'Device resale income', 'revenue', '101', 'Shop sales before tax'),
  ('4900', 'Refunds and credits given', 'revenue', '101', 'Income given back (reduces income)'),
  ('5000', 'Cost of devices sold', 'expense', null, 'What we paid for each device sold'),
  ('5010', 'Bonuses paid to sellers', 'expense', null, 'Bonus codes and rewards paid on top of an offer'),
  ('5100', 'Shipping and courier', 'expense', null, null),
  ('5200', 'Repairs and parts', 'expense', null, null),
  ('5900', 'Inventory adjustments', 'expense', null, 'Devices written off, and corrections after payout'),
  ('6000', 'Advertising and marketing', 'expense', null, null),
  ('6010', 'Referral partner commissions', 'expense', null, null),
  ('6100', 'Staff wages and commissions', 'expense', null, null),
  ('6200', 'Software and services', 'expense', null, null),
  ('6300', 'Rent and office', 'expense', null, null),
  ('6400', 'Bank and payment fees', 'expense', null, 'E-transfer fees and bank charges'),
  ('6900', 'Other expenses', 'expense', null, null),
  ('6990', 'Rounding differences', 'expense', null, null);

create table app.ledger_period (
  month        date primary key check (extract(day from month) = 1),
  closed_at    timestamptz,
  closed_by    uuid references app.staff (id) on delete set null,
  statement_at timestamptz
);
create index ledger_period_staff on app.ledger_period (closed_by);
create table app.journal (
  id          bigint generated always as identity primary key,
  source_key  text not null unique check (length(source_key) between 3 and 120),
  kind        text not null check (kind in ('payout_due', 'payout', 'payout_back', 'payout_void', 'correction', 'fee', 'shop_sale', 'partner', 'commission', 'expense', 'manual', 'reversal')),
  posted_on   date not null,
  event_on    date not null,
  ref         text check (length(ref) <= 80),
  memo        text not null check (length(memo) between 2 and 300),
  created_by  uuid references app.staff (id) on delete set null,
  created_at  timestamptz not null default now()
);
create index journal_posted on app.journal (posted_on);
create index journal_staff on app.journal (created_by);
create index journal_ref on app.journal (ref);
create table app.journal_line (
  id           bigint generated always as identity primary key,
  journal_id   bigint not null references app.journal (id),
  account_code text not null references app.ledger_account (code),
  debit_cents  bigint not null default 0 check (debit_cents >= 0),
  credit_cents bigint not null default 0 check (credit_cents >= 0),
  party_id     uuid,  -- the seller (2000), staff member (2210) or partner (2300); no foreign key, the books keep the line
  check ((debit_cents > 0) <> (credit_cents > 0))
);
create index journal_line_journal on app.journal_line (journal_id);
create index journal_line_account on app.journal_line (account_code);
create index journal_line_party on app.journal_line (party_id) where party_id is not null;
alter table app.ledger_account enable row level security; alter table app.ledger_period enable row level security; alter table app.journal enable row level security; alter table app.journal_line enable row level security;
revoke all on app.ledger_account, app.ledger_period, app.journal, app.journal_line from public, anon, authenticated;

-- expenses carry their GST/HST (an input tax credit) and how they were paid
alter table app.expense add column tax_cents integer not null default 0 check (tax_cents >= 0), add column paid_from text not null default '1010' check (paid_from in ('1010', '1020'));
alter table app.expense add constraint expense_tax_below check (tax_cents < amount_cents);
alter table app.expense_category add constraint expense_category_ledger foreign key (gl_code) references app.ledger_account (code);

-- every entry balances: checked at commit for each entry touched
create function app.journal_balanced() returns trigger language plpgsql security definer set search_path = app as $$
declare v_id bigint; v_d bigint; v_c bigint; v_n integer;
begin
  if tg_table_name = 'journal' then v_id := new.id; else v_id := new.journal_id; end if;
  select coalesce(sum(debit_cents), 0), coalesce(sum(credit_cents), 0), count(*) into v_d, v_c, v_n from app.journal_line where journal_id = v_id;
  if v_n < 2 or v_d <> v_c then raise exception 'Journal entry % does not balance (debits %, credits %, % lines).', v_id, v_d, v_c, v_n using errcode = '23514'; end if;
  return null;
end $$;
create constraint trigger journal_balanced after insert on app.journal deferrable initially deferred for each row execute function app.journal_balanced();
create constraint trigger journal_line_balanced after insert on app.journal_line deferrable initially deferred for each row execute function app.journal_balanced();
-- the books are written once
create function app.journal_frozen() returns trigger language plpgsql set search_path = app as $$
begin raise exception 'Journal entries cannot be changed or removed. Post a reversing entry instead.' using errcode = 'P0001'; end $$;
create trigger journal_frozen before update or delete on app.journal for each row execute function app.journal_frozen();
create trigger journal_line_frozen before update or delete on app.journal_line for each row execute function app.journal_frozen();
-- a closed month takes no entries: an automatic one lands on the first open day after it, a manual one is refused
create function app.journal_period() returns trigger language plpgsql security definer set search_path = app as $$
begin
  while exists (select 1 from app.ledger_period where month = date_trunc('month', new.posted_on)::date and closed_at is not null) loop
    if new.kind in ('manual', 'reversal', 'expense') then raise exception '% is closed. Reopen it or date the entry in an open month.', to_char(new.posted_on, 'FMMonth YYYY') using errcode = 'P0001'; end if;
    new.posted_on := (date_trunc('month', new.posted_on) + interval '1 month')::date;
  end loop;
  return new;
end $$;
create trigger journal_period before insert on app.journal for each row execute function app.journal_period();

-- Post one entry. p_lines: [{a, cents (+ debit, - credit), party}]; lines on one account and party are added up, zero
-- lines dropped. A key seen before posts nothing (null back), so every event posts once.
create function app.ledger_post(p_key text, p_kind text, p_on date, p_ref text, p_memo text, p_lines jsonb, p_staff uuid default null) returns bigint
language plpgsql security definer set search_path = app as $$
declare v_id bigint;
begin
  if exists (select 1 from app.journal where source_key = p_key) then return null; end if;
  insert into app.journal (source_key, kind, posted_on, event_on, ref, memo, created_by) values (p_key, p_kind, p_on, p_on, left(p_ref, 80), left(p_memo, 300), p_staff) returning id into v_id;
  insert into app.journal_line (journal_id, account_code, debit_cents, credit_cents, party_id)
    select v_id, a, greatest(s, 0), greatest(-s, 0), party from (
      select x ->> 'a' a, nullif(x ->> 'party', '')::uuid party, sum((x ->> 'cents')::bigint) s from jsonb_array_elements(p_lines) x group by 1, 2) g where s <> 0;
  set constraints app.journal_balanced, app.journal_line_balanced immediate;
  set constraints app.journal_balanced, app.journal_line_balanced deferred;
  return v_id;
end $$;
-- the reverse of an entry already posted (every line swapped), under its own key
create function app.ledger_reverse(p_of text, p_key text, p_kind text, p_on date, p_memo text, p_staff uuid default null) returns bigint
language sql security definer set search_path = app as $$
  select app.ledger_post(p_key, p_kind, p_on, j.ref, p_memo, (select jsonb_agg(jsonb_build_object('a', l.account_code, 'party', l.party_id, 'cents', l.credit_cents - l.debit_cents)) from app.journal_line l where l.journal_id = j.id), p_staff)
  from app.journal j where j.source_key = p_of $$;
create function app.ledger_day(t timestamptz) returns date language sql stable set search_path = app as $$ select (coalesce(t, now()) at time zone 'America/Toronto')::date $$;
create function app.ledger_cash(p_method text) returns text language sql immutable set search_path = app as $$ select case when p_method = 'cash' then '1020' else '1010' end $$;

-- ------------------------------------------------------------------ the sweep: posts what is new, idempotently
create function app.ledger_sweep(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare r record; v_n integer := 0; v_err integer := 0; v_lim integer := greatest(least(coalesce((p ->> 'limit')::integer, 500), 100000), 1);
  v_month date := (date_trunc('month', now() at time zone 'America/Toronto') - interval '1 month')::date; v_s jsonb; v_t jsonb; v_bps numeric := app.setting_num('ledger_hst_bps', 1300);
begin
  if not app.setting_bool('ledger_on', true) then return jsonb_build_object('posted', 0, 'failed', 0); end if;
  for r in
    select 'payout_due:' || y.id k, 1 o, y.id::text i from app.payout y where y.kind = 'payout' and y.amount_cents > 0 and y.status <> 'void' and not exists (select 1 from app.journal j where j.source_key = 'payout_due:' || y.id)
    union all select 'payout_sent:' || y.id, 2, y.id::text from app.payout y where y.kind = 'payout' and y.status = 'sent' and not exists (select 1 from app.journal j where j.source_key = 'payout_sent:' || y.id)
    union all select 'payout_fee:' || y.id, 3, y.id::text from app.payout y where y.status = 'sent' and y.amount_cents > 0 and coalesce(y.method, 'etransfer') <> 'cash' and app.setting_num('ledger_payout_fee_cents', 150) > 0
      and not exists (select 1 from app.journal j where j.source_key = 'payout_fee:' || y.id)
    union all select 'payout_void:' || y.id, 4, y.id::text from app.payout y where y.kind = 'payout' and y.status = 'void' and exists (select 1 from app.journal j where j.source_key = 'payout_due:' || y.id)
      and not exists (select 1 from app.journal j where j.source_key = 'payout_void:' || y.id)
    union all select 'payout_back:' || y.id, 5, y.id::text from app.payout y where y.status = 'failed' and exists (select 1 from app.journal j where j.source_key = 'payout_sent:' || y.id)
      and not exists (select 1 from app.journal j where j.source_key = 'payout_back:' || y.id)
    union all select 'correction:' || y.id, 6, y.id::text from app.payout y where y.kind = 'correction' and y.status = 'sent' and not exists (select 1 from app.journal j where j.source_key = 'correction:' || y.id)
    union all select 'shop:' || x.id, 7, x.id::text from app.resale_item x where x.status = 'sold' and not exists (select 1 from app.journal j where j.source_key = 'shop:' || x.id)
    union all select 'partner_earned:' || e.id, 8, e.id::text from app.partner_earning e where e.cents > 0 and not exists (select 1 from app.journal j where j.source_key = 'partner_earned:' || e.id)
    union all select 'partner_paid:' || e.id, 9, e.id::text from app.partner_earning e where e.cents > 0 and e.paid_at is not null and not exists (select 1 from app.journal j where j.source_key = 'partner_paid:' || e.id)
    union all select 'commission:' || c.month || ':' || x.staff_id, 10, c.month || ':' || x.staff_id from app.commission_month c cross join lateral app.commission_rows(c.month) x
      where x.cents <> 0 and not exists (select 1 from app.journal j where j.source_key = 'commission:' || c.month || ':' || x.staff_id)
    union all select 'expense:' || e.id, 11, e.id::text from app.expense e where not exists (select 1 from app.journal j where j.source_key = 'expense:' || e.id)
    order by 2 limit v_lim
  loop
    begin
      case r.o
        -- the device enters inventory at what we pay (the bonus on top is an expense); the seller is owed the payout
        when 1 then perform app.ledger_post(r.k, 'payout_due', app.ledger_day(y.created_at), s.code, 'Payout due to the seller for ' || s.code,
            jsonb_build_array(jsonb_build_object('a', '1200', 'cents', y.amount_cents - least(s.bonus_cents, y.amount_cents)), jsonb_build_object('a', '5010', 'cents', least(s.bonus_cents, y.amount_cents)),
              jsonb_build_object('a', '2000', 'party', y.seller_id, 'cents', -y.amount_cents)))
          from app.payout y join app.sale s on s.id = y.sale_id where y.id = r.i::uuid;
        when 2 then perform app.ledger_post(r.k, 'payout', app.ledger_day(y.sent_at), s.code, 'Payout sent to the seller for ' || s.code || ' (' || coalesce(y.method, 'e-Transfer') || ')',
            jsonb_build_array(jsonb_build_object('a', '2000', 'party', y.seller_id, 'cents', y.amount_cents), jsonb_build_object('a', app.ledger_cash(y.method), 'cents', -y.amount_cents)))
          from app.payout y join app.sale s on s.id = y.sale_id where y.id = r.i::uuid and exists (select 1 from app.journal j where j.source_key = 'payout_due:' || y.id);
        when 3 then perform app.ledger_post(r.k, 'fee', app.ledger_day(y.sent_at), s.code, 'E-transfer fee on the payout for ' || s.code,
            jsonb_build_array(jsonb_build_object('a', '6400', 'cents', app.setting_num('ledger_payout_fee_cents', 150)::bigint), jsonb_build_object('a', '1010', 'cents', -app.setting_num('ledger_payout_fee_cents', 150)::bigint)))
          from app.payout y join app.sale s on s.id = y.sale_id where y.id = r.i::uuid;
        when 4 then perform app.ledger_reverse('payout_due:' || r.i, r.k, 'payout_void', app.ledger_day(now()), 'Payout cancelled for ' || coalesce((select s.code from app.payout y join app.sale s on s.id = y.sale_id where y.id = r.i::uuid), 'a sale'));
        when 5 then perform app.ledger_reverse('payout_sent:' || r.i, r.k, 'payout_back', app.ledger_day(now()), 'Payout came back for ' || coalesce((select s.code from app.payout y join app.sale s on s.id = y.sale_id where y.id = r.i::uuid), 'a sale'));
        -- a correction after payout: more paid adds to the device's cost, money back takes it off (inventory adjustment)
        when 6 then perform app.ledger_post(r.k, 'correction', app.ledger_day(y.sent_at), s.code, 'Correction after payout for ' || s.code,
            jsonb_build_array(jsonb_build_object('a', case when exists (select 1 from app.resale_item ri join app.sale_device sd on sd.id = ri.sale_device_id where sd.sale_id = s.id and ri.status = 'sold') then '5900' else '1200' end, 'cents', y.amount_cents),
              jsonb_build_object('a', app.ledger_cash(y.method), 'cents', -y.amount_cents)))
          from app.payout y join app.sale s on s.id = y.sale_id where y.id = r.i::uuid;
        -- a shop sale: the price includes GST/HST; the device's cost leaves inventory
        when 7 then perform app.ledger_post(r.k, 'shop_sale', app.ledger_day(x.sold_at), x.number, 'Shop sale ' || x.number || ': ' || x.title,
            jsonb_build_array(jsonb_build_object('a', '1010', 'cents', x.price_cents), jsonb_build_object('a', '2100', 'cents', -round(x.price_cents * v_bps / (10000 + v_bps))::bigint),
              jsonb_build_object('a', '4000', 'cents', -(x.price_cents - round(x.price_cents * v_bps / (10000 + v_bps))::bigint)),
              jsonb_build_object('a', '5000', 'cents', coalesce(sd.final_unit_cents, sd.unit_cents, 0)), jsonb_build_object('a', '1200', 'cents', -coalesce(sd.final_unit_cents, sd.unit_cents, 0))))
          from app.resale_item x left join app.sale_device sd on sd.id = x.sale_device_id where x.id = r.i::uuid;
        when 8 then perform app.ledger_post(r.k, 'partner', app.ledger_day(e.earned_at), s.code, 'Referral commission earned on ' || coalesce(s.code, 'a sale'),
            jsonb_build_array(jsonb_build_object('a', '6010', 'cents', e.cents), jsonb_build_object('a', '2300', 'party', e.partner_id, 'cents', -e.cents)))
          from app.partner_earning e left join app.sale s on s.id = e.sale_id where e.id = r.i::uuid;
        when 9 then perform app.ledger_post(r.k, 'partner', app.ledger_day(e.paid_at), coalesce(e.paid_ref, s.code), 'Referral commission paid',
            jsonb_build_array(jsonb_build_object('a', '2300', 'party', e.partner_id, 'cents', e.cents), jsonb_build_object('a', '1010', 'cents', -e.cents)))
          from app.partner_earning e left join app.sale s on s.id = e.sale_id where e.id = r.i::uuid and exists (select 1 from app.journal j where j.source_key = 'partner_earned:' || e.id);
        when 10 then perform app.ledger_post(r.k, 'commission', (split_part(r.i, ':', 1)::date + interval '1 month' - interval '1 day')::date, to_char(split_part(r.i, ':', 1)::date, 'YYYY-MM'),
            'Sales commission for ' || to_char(split_part(r.i, ':', 1)::date, 'FMMonth YYYY') || ': ' || x.name,
            jsonb_build_array(jsonb_build_object('a', '6100', 'cents', x.cents), jsonb_build_object('a', '2210', 'party', x.staff_id, 'cents', -x.cents)))
          from app.commission_rows(split_part(r.i, ':', 1)::date) x where x.staff_id = split_part(r.i, ':', 2)::uuid;
        else perform app.ledger_post(r.k, 'expense', e.spent_on, left(e.vendor, 80), 'Expense: ' || e.vendor || coalesce(', ' || e.note, ''),
            jsonb_build_array(jsonb_build_object('a', c.gl_code, 'cents', e.amount_cents - e.tax_cents), jsonb_build_object('a', '1300', 'cents', e.tax_cents), jsonb_build_object('a', e.paid_from, 'cents', -e.amount_cents)), e.created_by)
          from app.expense e join app.expense_category c on c.slug = e.category where e.id = r.i::uuid;
      end case;
      if exists (select 1 from app.journal where source_key = r.k) then v_n := v_n + 1; end if;
    exception when others then
      v_err := v_err + 1;
      if not exists (select 1 from app.todo where kind = 'ledger_failed' and done_at is null and detail like r.k || ':%') then
        insert into app.todo (title, detail, priority, source, kind, role, due, url)
        values ('The books could not post ' || r.k || ': check it on Accounting', left(r.k || ': ' || sqlerrm, 500), 2, 'ledger', 'ledger_failed', 'finance', app.today_toronto() + 1, '/staff/accounting');
      end if;
    end;
  end loop;
  -- the month's books for Finance, once, for last month (from the first month with entries)
  if not coalesce((p ->> 'no_statement')::boolean, false) and app.setting_bool('ledger_statement_on', true) and exists (select 1 from app.journal where posted_on < v_month + interval '1 month')
     and not exists (select 1 from app.ledger_period where month = v_month and statement_at is not null) then
    insert into app.ledger_period (month, statement_at) values (v_month, now()) on conflict (month) do update set statement_at = now();
    v_s := app.ledger_report(jsonb_build_object('view', 'pl', 'from', v_month, 'to', (v_month + interval '1 month' - interval '1 day')::date));
    v_t := app.ledger_report(jsonb_build_object('view', 'tax', 'from', v_month, 'to', (v_month + interval '1 month' - interval '1 day')::date));
    perform app.notify_staff('staff_ledger_statement', array['finance'], jsonb_build_object('month_label', to_char(v_month, 'FMMonth YYYY'), 'month', v_month::text,
        'income', app.money((v_s ->> 'revenue_cents')::integer), 'expenses', app.money((v_s ->> 'expense_cents')::integer), 'net', app.money((v_s ->> 'net_cents')::integer),
        'net_tax', app.money((select (l ->> 'cents')::integer from jsonb_array_elements(v_t -> 'lines') l where l ->> 'line' = '109')),
        'owed', app.money((select coalesce(sum(credit_cents - debit_cents), 0)::integer from app.journal_line where account_code in ('2000', '2210', '2300')))),
      'The books for ' || to_char(v_month, 'FMMonth YYYY'), '/staff/accounting?view=pl&from=' || v_month || '&to=' || (v_month + interval '1 month' - interval '1 day')::date, 'normal', 'ledger_statement:' || v_month);
  end if;
  if v_n > 0 then perform app.live_bump(array['accounting']); end if;
  return jsonb_build_object('posted', v_n, 'failed', v_err);
end $$;
create function app.ledger_tick() returns jsonb language sql security definer set search_path = app as $$ select app.ledger_sweep('{}'::jsonb) $$;

-- ------------------------------------------------------------------ reports (one read for the page, the exports and the statement)
create function app.ledger_party(p_id uuid) returns text language sql stable security definer set search_path = app as $$
  select coalesce((select coalesce(name, email) from app.seller where id = p_id), (select name from app.staff where id = p_id), (select name from app.partner where id = p_id)) $$;
create function app.ledger_report(p jsonb) returns jsonb language plpgsql stable security definer set search_path = app as $$
declare v_view text := coalesce(nullif(p ->> 'view', ''), 'tb'); v_today date := app.today_toronto();
  v_from date := coalesce(nullif(p ->> 'from', '')::date, date_trunc('month', v_today)::date); v_to date := coalesce(nullif(p ->> 'to', '')::date, v_today); v jsonb;
  v_103 bigint; v_104 bigint; v_101 bigint; v_106 bigint;
begin
  if v_to < v_from then raise exception 'The end date is before the start date.' using errcode = 'P0001'; end if;
  v := jsonb_build_object('view', v_view, 'from', v_from, 'to', v_to, 'currency', 'CAD',
    'periods', (select coalesce(jsonb_agg(jsonb_build_object('month', month, 'closed_at', closed_at, 'by', (select name from app.staff where id = closed_by)) order by month desc), '[]') from app.ledger_period where closed_at is not null),
    'problems', (select count(*) from app.todo where kind = 'ledger_failed' and done_at is null));
  if v_view = 'tb' then
    return v || jsonb_build_object('rows', (select coalesce(jsonb_agg(jsonb_build_object('code', a.code, 'name', a.name, 'type', a.type, 'debit_cents', coalesce(t.d, 0), 'credit_cents', coalesce(t.c, 0)) order by a.code), '[]')
      from app.ledger_account a left join (select l.account_code, sum(l.debit_cents) d, sum(l.credit_cents) c from app.journal_line l join app.journal j on j.id = l.journal_id where j.posted_on <= v_to group by 1) t on t.account_code = a.code
      where coalesce(t.d, 0) + coalesce(t.c, 0) > 0 or a.active));
  elsif v_view = 'pl' then
    select v || jsonb_build_object('rows', coalesce(jsonb_agg(jsonb_build_object('code', code, 'name', name, 'type', type, 'cents', cents) order by code), '[]'),
        'revenue_cents', coalesce(sum(cents) filter (where type = 'revenue'), 0), 'expense_cents', coalesce(sum(cents) filter (where type = 'expense'), 0),
        'net_cents', coalesce(sum(cents) filter (where type = 'revenue'), 0) - coalesce(sum(cents) filter (where type = 'expense'), 0)) into v
      from (select a.code, a.name, a.type, coalesce(sum(case when a.type = 'revenue' then l.credit_cents - l.debit_cents else l.debit_cents - l.credit_cents end), 0)::bigint cents
        from app.ledger_account a left join app.journal_line l on l.account_code = a.code and exists (select 1 from app.journal j where j.id = l.journal_id and j.posted_on between v_from and v_to)
        where a.type in ('revenue', 'expense') group by a.code, a.name, a.type) s;
    return v;
  elsif v_view = 'bs' then
    return v || (select jsonb_build_object('rows', coalesce(jsonb_agg(jsonb_build_object('code', code, 'name', name, 'type', type, 'cents', cents) order by code) filter (where type in ('asset', 'liability', 'equity')), '[]'),
        'assets_cents', coalesce(sum(cents) filter (where type = 'asset'), 0), 'liabilities_cents', coalesce(sum(cents) filter (where type = 'liability'), 0),
        'earnings_cents', coalesce(sum(cents) filter (where type = 'revenue'), 0) - coalesce(sum(cents) filter (where type = 'expense'), 0),
        'equity_cents', coalesce(sum(cents) filter (where type = 'equity'), 0) + coalesce(sum(cents) filter (where type = 'revenue'), 0) - coalesce(sum(cents) filter (where type = 'expense'), 0))
      from (select a.code, a.name, a.type, coalesce(sum(case when a.type in ('asset', 'expense') then l.debit_cents - l.credit_cents else l.credit_cents - l.debit_cents end), 0)::bigint cents
        from app.ledger_account a left join app.journal_line l on l.account_code = a.code and exists (select 1 from app.journal j where j.id = l.journal_id and j.posted_on <= v_to) group by a.code, a.name, a.type) s);
  elsif v_view = 'gl' then
    return v || jsonb_build_object('account', nullif(p ->> 'account', ''), 'rows', (select coalesce(jsonb_agg(jsonb_build_object('id', j.id, 'posted_on', j.posted_on, 'kind', j.kind, 'ref', j.ref, 'memo', j.memo, 'code', l.account_code,
        'name', a.name, 'debit_cents', l.debit_cents, 'credit_cents', l.credit_cents, 'party', app.ledger_party(l.party_id)) order by j.posted_on, j.id, l.id), '[]')
      from (select * from app.journal j where j.posted_on between v_from and v_to order by j.posted_on desc, j.id desc limit 2000) j join app.journal_line l on l.journal_id = j.id join app.ledger_account a on a.code = l.account_code
      where coalesce(p ->> 'account', '') = '' or l.account_code = p ->> 'account'));
  elsif v_view = 'tax' then
    -- the GST/HST return (GST34) for the period: 101 sales, 103 tax collected, 104 adjustments (tax given back), 106 ITCs, 109 net tax
    select coalesce(sum(l.credit_cents - l.debit_cents), 0) into v_101 from app.journal_line l join app.journal j on j.id = l.journal_id join app.ledger_account a on a.code = l.account_code where a.cra_line = '101' and j.posted_on between v_from and v_to;
    select coalesce(sum(l.credit_cents), 0), -coalesce(sum(l.debit_cents), 0) into v_103, v_104 from app.journal_line l join app.journal j on j.id = l.journal_id where l.account_code = '2100' and j.kind not in ('manual', 'reversal') and j.posted_on between v_from and v_to;
    select coalesce(sum(l.debit_cents - l.credit_cents), 0) into v_106 from app.journal_line l join app.journal j on j.id = l.journal_id where l.account_code = '1300' and j.posted_on between v_from and v_to;
    return v || jsonb_build_object('lines', jsonb_build_array(
      jsonb_build_object('line', '101', 'label', 'Sales and other revenue', 'cents', v_101), jsonb_build_object('line', '103', 'label', 'GST/HST collected or collectible', 'cents', v_103),
      jsonb_build_object('line', '104', 'label', 'Adjustments (tax given back)', 'cents', v_104), jsonb_build_object('line', '105', 'label', 'Total GST/HST and adjustments', 'cents', v_103 + v_104),
      jsonb_build_object('line', '106', 'label', 'Input tax credits (ITCs)', 'cents', v_106), jsonb_build_object('line', '108', 'label', 'Total ITCs and adjustments', 'cents', v_106),
      jsonb_build_object('line', '109', 'label', 'Net tax', 'cents', v_103 + v_104 - v_106)));
  elsif v_view = 'payouts' then
    return v || jsonb_build_object('rows', (select coalesce(jsonb_agg(jsonb_build_object('party_id', party_id, 'what', a.name, 'name', coalesce(app.ledger_party(o.party_id), 'Closed account'), 'cents', owed) order by a.code, owed desc), '[]')
      from (select account_code, party_id, sum(credit_cents - debit_cents) owed from app.journal_line where account_code in ('2000', '2210', '2300') and party_id is not null group by 1, 2 having sum(credit_cents - debit_cents) <> 0) o
        join app.ledger_account a on a.code = o.account_code),
      'total_cents', (select coalesce(sum(credit_cents - debit_cents), 0) from app.journal_line where account_code in ('2000', '2210', '2300')));
  elsif v_view = 'journal' then
    return v || jsonb_build_object('accounts', (select jsonb_agg(jsonb_build_object('code', code, 'name', name) order by code) from app.ledger_account where active),
      'rows', (select coalesce(jsonb_agg(jsonb_build_object('id', j.id, 'posted_on', j.posted_on, 'kind', j.kind, 'ref', j.ref, 'memo', j.memo, 'by', (select name from app.staff where id = j.created_by),
        'reversed', exists (select 1 from app.journal r where r.source_key = 'reverse:' || j.id),
        'lines', (select jsonb_agg(jsonb_build_object('code', l.account_code, 'debit_cents', l.debit_cents, 'credit_cents', l.credit_cents) order by l.id) from app.journal_line l where l.journal_id = j.id)) order by j.id desc), '[]')
      from (select * from app.journal where kind in ('manual', 'reversal', 'expense') and posted_on between v_from and v_to order by id desc limit 300) j),
      'audit', (select coalesce(jsonb_agg(jsonb_build_object('at', a.at, 'who', coalesce((select name from app.staff where id::text = a.actor), a.actor), 'action', a.action, 'subject', a.subject, 'memo', a.detail ->> 'memo') order by a.at desc), '[]')
        from (select * from app.audit_log where action like 'ledger.%' order by at desc limit 100) a));
  end if;
  raise exception 'Choose a report.' using errcode = 'P0001';
end $$;
create function app.accounting(p jsonb) returns jsonb language plpgsql stable security definer set search_path = app as $$
begin
  return app.ledger_report(p);
exception when invalid_datetime_format or datetime_field_overflow then raise exception 'Enter dates as YYYY-MM-DD.' using errcode = 'P0001';
end $$;

-- a manual entry (up to 8 lines: account_N, debit_N, credit_N in dollars) or the reversal of one; both audited
create function app.ledger_entry(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare v_lines jsonb := '[]'; i integer; v_a text; v_d bigint; v_c bigint; v_sd bigint := 0; v_sc bigint := 0; v_id bigint; jr app.journal;
  v_on date := coalesce(nullif(p ->> 'posted_on', '')::date, app.today_toronto()); v_memo text := btrim(left(coalesce(p ->> 'memo', ''), 300));
begin
  if p ->> 'action' = 'reverse' then
    select * into jr from app.journal where id = (p ->> 'id')::bigint and kind in ('manual', 'expense');
    if jr.id is null then raise exception 'Only a manual entry or an expense can be reversed here.' using errcode = 'P0001'; end if;
    v_id := app.ledger_reverse(jr.source_key, 'reverse:' || jr.id, 'reversal', v_on, 'Reverses entry ' || jr.id || ': ' || jr.memo, app.staff_now());
    if v_id is null then raise exception 'This entry was already reversed.' using errcode = 'P0001'; end if;
  else
    if length(v_memo) < 2 then raise exception 'Say what the entry is for.' using errcode = 'P0001'; end if;
    for i in 1..8 loop
      v_a := nullif(btrim(p ->> ('account_' || i)), '');
      v_d := coalesce(round(nullif(btrim(p ->> ('debit_' || i)), '')::numeric * 100), 0); v_c := coalesce(round(nullif(btrim(p ->> ('credit_' || i)), '')::numeric * 100), 0);
      continue when v_a is null and v_d = 0 and v_c = 0;
      if v_a is null or not exists (select 1 from app.ledger_account where code = v_a and active) then raise exception 'Line %: choose an account.', i using errcode = 'P0001'; end if;
      if v_d < 0 or v_c < 0 or (v_d > 0) = (v_c > 0) then raise exception 'Line %: enter a debit or a credit, not both.', i using errcode = 'P0001'; end if;
      v_lines := v_lines || jsonb_build_array(jsonb_build_object('a', v_a, 'cents', v_d - v_c)); v_sd := v_sd + v_d; v_sc := v_sc + v_c;
    end loop;
    if jsonb_array_length(v_lines) < 2 then raise exception 'An entry needs at least two lines.' using errcode = 'P0001'; end if;
    if v_sd <> v_sc then raise exception 'Debits (%) and credits (%) must be equal.', app.money(v_sd::integer), app.money(v_sc::integer) using errcode = 'P0001'; end if;
    v_id := app.ledger_post('manual:' || gen_random_uuid(), 'manual', v_on, nullif(btrim(left(p ->> 'ref', 80)), ''), v_memo, v_lines, app.staff_now());
  end if;
  insert into app.audit_log (actor, action, subject, detail) values (app.staff_now()::text, 'ledger.' || coalesce(nullif(p ->> 'action', ''), 'entry'), v_id::text,
    jsonb_build_object('memo', coalesce(nullif(v_memo, ''), jr.memo), 'on', v_on, 'lines', v_lines));
  perform app.live_bump(array['accounting']);
  return jsonb_build_object('ok', true, 'id', v_id);
exception when invalid_text_representation or invalid_datetime_format or datetime_field_overflow then raise exception 'Enter amounts like 12.50 and dates as YYYY-MM-DD.' using errcode = 'P0001';
end $$;

-- close a month (Finance or Admin, a month that has ended) or reopen it (Admin only)
create function app.ledger_period_set(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare v_m date;
begin
  begin v_m := date_trunc('month', nullif(p ->> 'month', '')::date)::date; exception when others then v_m := null; end;
  if v_m is null then raise exception 'Choose a month.' using errcode = 'P0001'; end if;
  if p ->> 'action' = 'reopen' then
    if app.staff_role_now() is distinct from 'admin' then raise exception 'Only an Admin reopens a month.' using errcode = '42501'; end if;
    update app.ledger_period set closed_at = null, closed_by = null where month = v_m and closed_at is not null;
    if not found then raise exception 'That month is open.' using errcode = 'P0001'; end if;
  else
    if v_m >= date_trunc('month', now() at time zone 'America/Toronto')::date then raise exception 'Only a month that has ended can be closed.' using errcode = 'P0001'; end if;
    if exists (select 1 from app.todo where kind = 'ledger_failed' and done_at is null) then raise exception 'Some money events could not be posted yet. Fix them first (see the To do list).' using errcode = 'P0001'; end if;
    perform app.ledger_sweep('{"no_statement": true, "limit": 100000}'::jsonb);
    insert into app.ledger_period (month, closed_at, closed_by) values (v_m, now(), app.staff_now()) on conflict (month) do update set closed_at = now(), closed_by = app.staff_now() where app.ledger_period.closed_at is null;
  end if;
  insert into app.audit_log (actor, action, subject, detail) values (app.staff_now()::text, 'ledger.' || coalesce(nullif(p ->> 'action', ''), 'close'), v_m::text, jsonb_build_object('memo', to_char(v_m, 'FMMonth YYYY')));
  perform app.live_bump(array['accounting']);
  return jsonb_build_object('ok', true);
end $$;

-- expenses: GST/HST and how it was paid are taken with each; posted at once; a removed expense is reversed in the books
select pg_temp.patch_fn('app.expense_add(jsonb)'::regprocedure, $o$declare v_on date := nullif(p ->> 'spent_on', '')::date;$o$, $n$declare v_on date := nullif(p ->> 'spent_on', '')::date; v_id uuid;$n$);
select pg_temp.patch_fn('app.expense_add(jsonb)'::regprocedure,
  $o$  insert into app.expense (spent_on, category, amount_cents, vendor, note, created_by) values (v_on, p ->> 'category', (p ->> 'amount_cents')::integer, trim(p ->> 'vendor'), nullif(trim(p ->> 'note'), ''), app.staff_now());$o$,
  $n$  if coalesce(nullif(p ->> 'tax_cents', ''), '0') !~ '^[0-9]+$' or coalesce(nullif(p ->> 'tax_cents', ''), '0')::integer >= (p ->> 'amount_cents')::integer then raise exception 'The GST/HST must be less than the total.' using errcode = 'P0001'; end if;
  if coalesce(nullif(p ->> 'paid_from', ''), '1010') not in ('1010', '1020') then raise exception 'Choose how it was paid.' using errcode = 'P0001'; end if;
  insert into app.expense (spent_on, category, amount_cents, vendor, note, created_by, tax_cents, paid_from) values (v_on, p ->> 'category', (p ->> 'amount_cents')::integer, trim(p ->> 'vendor'), nullif(trim(p ->> 'note'), ''), app.staff_now(),
    coalesce(nullif(p ->> 'tax_cents', ''), '0')::integer, coalesce(nullif(p ->> 'paid_from', ''), '1010')) returning id into v_id;
  perform app.ledger_sweep('{"no_statement": true, "limit": 50}'::jsonb);
  insert into app.audit_log (actor, action, subject, detail) values (app.staff_now()::text, 'ledger.expense', v_id::text, jsonb_build_object('memo', trim(p ->> 'vendor'), 'on', v_on, 'cents', (p ->> 'amount_cents')::integer));$n$);
select pg_temp.patch_fn('app.expense_remove(jsonb)'::regprocedure,
  $o$  delete from app.expense where id = e.id;$o$,
  $n$  perform app.ledger_reverse('expense:' || e.id, 'expense_removed:' || e.id, 'reversal', app.today_toronto(), 'Expense removed: ' || e.vendor, app.staff_now());
  delete from app.expense where id = e.id;$n$);

insert into app.guide_page values ('staff', 'accounting', '/staff/accounting');
insert into app.notification_type (code, audience, category, label) values ('staff_ledger_statement', 'staff', 'staff', 'The month''s books');
insert into app.door_route (route, fn, roles, refusal) values
  ('staff_read:accounting', 'app.accounting', array['finance'], 'This is for Finance and administrators.'),
  ('staff_do:ledger_entry', 'app.ledger_entry', array['finance'], 'This is for Finance and administrators.'),
  ('staff_do:ledger_period', 'app.ledger_period_set', array['finance'], 'This is for Finance and administrators.');

revoke all on function app.journal_balanced(), app.journal_frozen(), app.journal_period(), app.ledger_post(text, text, date, text, text, jsonb, uuid), app.ledger_reverse(text, text, text, date, text, uuid), app.ledger_day(timestamptz),
  app.ledger_cash(text), app.ledger_sweep(jsonb), app.ledger_tick(), app.ledger_party(uuid), app.ledger_report(jsonb), app.accounting(jsonb), app.ledger_entry(jsonb), app.ledger_period_set(jsonb) from public, anon, authenticated;
grant execute on function app.ledger_tick() to service_role;

-- the backfill: every existing money event is posted now (no statement for months before the books existed)
select app.ledger_sweep('{"no_statement": true, "limit": 100000}'::jsonb);
insert into app.ledger_period (month, statement_at)
select m, now() from generate_series(coalesce((select date_trunc('month', min(posted_on)) from app.journal), date_trunc('month', now() at time zone 'America/Toronto') - interval '1 month'),
  date_trunc('month', now() at time zone 'America/Toronto') - interval '1 month', interval '1 month') m
on conflict (month) do nothing;

update app.schema_marker set version = 52, applied_at = now();
