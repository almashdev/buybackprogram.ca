-- Release 4, part 2: staff results and money, the staff assistant, and seller rewards.
--   * Commissions for Sales: an amount per paid device on the sales they own, by monthly tier, taken back when a paid
--     sale is corrected down or returned; a month is locked by Admin, then each person gets their statement.
--   * Role KPIs with targets and a scorecard per person (Sales, Intake, Finance), and the working mode of the day.
--   * The company monthly statement: money out for devices, bonuses, partner and staff commissions, expenses by
--     category with their ledger accounts, and money in from the shop; drafted on the 1st, finalised by Admin, as
--     CSV and PDF.
--   * The staff assistant (floating, every role): answers from the guides for the person's role and today's counts;
--     the model only inside the day's allowance, the guide search otherwise.
--   * Seller rewards: tiers by devices sold in 24 months; the top two tiers get a bonus on their birthday and in the
--     holiday season (owner rule), every tier change is emailed.
-- From CarmaCars 0021, 0037, 0058, 0059, 0079, 0080, 0174, 0214, 1305, 1504, adapted.

insert into app.setting (key, value, label, grp, is_public) values
  ('commission_on', 'true', 'Pay Sales a commission on the paid devices of the sales they own', 'staff', false),
  ('assistant_on', 'true', 'Show the staff assistant on every staff page', 'staff', false),
  ('statement_draft_day', '1', 'Day of the month the company statement for last month is drafted', 'money', false),
  ('rewards_on', 'true', 'Seller rewards: tiers by devices sold, birthday and holiday bonuses for the top two tiers', 'rewards', false),
  ('rewards_birthday_cents', '1000', 'Birthday bonus for the second tier, in cents (the top tier gets double)', 'rewards', false),
  ('rewards_holiday_cents', '1000', 'Holiday season bonus for the second tier, in cents (the top tier gets double)', 'rewards', false),
  ('rewards_holiday_day', '"12-01"', 'Day the holiday season bonus is sent (month-day)', 'rewards', false),
  ('rewards_code_days', '60', 'Days a rewards bonus code stays good', 'rewards', false);

-- ------------------------------------------------------------------ commissions
create table app.commission_tier (
  min_devices        integer primary key check (min_devices >= 0),
  per_device_cents   integer not null check (per_device_cents between 0 and 10000)
);
-- your default, confirm: $2 a device, $3 from 50 devices in the month, $4 from 150
insert into app.commission_tier values (0, 200), (50, 300), (150, 400);
alter table app.commission_tier enable row level security;
revoke all on app.commission_tier from public, anon, authenticated;
alter table app.staff add column commission_on boolean not null default true;
create table app.commission (
  id          uuid primary key default gen_random_uuid(),
  staff_id    uuid not null references app.staff (id) on delete cascade,
  sale_id     uuid not null references app.sale (id) on delete cascade,
  month       date not null check (extract(day from month) = 1),
  devices     integer not null,
  cents       integer not null,
  kind        text not null check (kind in ('earned', 'taken_back')),
  payout_id   uuid unique references app.payout (id) on delete set null,
  note        text,
  created_at  timestamptz not null default now()
);
create unique index commission_earned_once on app.commission (sale_id) where kind = 'earned';
create index commission_staff_month on app.commission (staff_id, month);
alter table app.commission enable row level security;
revoke all on app.commission from public, anon, authenticated;
create table app.commission_month (
  month      date primary key check (extract(day from month) = 1),
  locked_at  timestamptz not null default now(),
  locked_by  uuid references app.staff (id) on delete set null
);
create index commission_month_by on app.commission_month (locked_by);
alter table app.commission_month enable row level security;
revoke all on app.commission_month from public, anon, authenticated;
insert into app.notification_type (code, audience, category, label) values ('staff_commission_statement', 'staff', 'staff', 'Monthly commission statement'), ('staff_company_statement_ready', 'staff', 'staff', 'Company statement draft ready');

create function app.commission_month_open(p_month date) returns date language sql stable set search_path = app as $$
  select case when exists (select 1 from app.commission_month where month = p_month) then (p_month + interval '1 month')::date else p_month end $$;
-- When a sale is paid out its owner earns per paid device (the rate is set by the month's tier). When a payout is
-- corrected down afterwards, the same share of the commission comes off, in the month that is open.
create function app.commission_on_sale() returns trigger
language plpgsql security definer set search_path = app as $$
declare v_role text; v_dev integer;
begin
  if not app.setting_bool('commission_on', true) or new.owner_id is null then return new; end if;
  select role into v_role from app.staff where id = new.owner_id and commission_on;
  if v_role is distinct from 'sales' then return new; end if;
  if new.status = 'paid_out' and old.status is distinct from 'paid_out' then
    select count(*) into v_dev from app.sale_device where sale_id = new.id and not missing and coalesce(final_unit_cents, unit_cents) > 0;
    insert into app.commission (staff_id, sale_id, month, devices, cents, kind)
    values (new.owner_id, new.id, app.commission_month_open(date_trunc('month', coalesce(new.paid_at, now()) at time zone 'America/Toronto')::date), greatest(v_dev, 1), 0, 'earned') on conflict do nothing;
  end if;
  return new;
end $$;
create trigger sale_commission after update of status on app.sale for each row execute function app.commission_on_sale();
create function app.commission_on_correction() returns trigger
language plpgsql security definer set search_path = app as $$
declare c app.commission; v_paid bigint; v_rate integer;
begin
  if new.kind <> 'correction' or new.amount_cents >= 0 or new.status <> 'sent' or (tg_op = 'UPDATE' and old.status = 'sent') then return new; end if;
  select * into c from app.commission where sale_id = new.sale_id and kind = 'earned';
  if c.id is null then return new; end if;
  select coalesce(sum(amount_cents), 0) into v_paid from app.payout where sale_id = new.sale_id and kind = 'payout' and status = 'sent';
  select per_device into v_rate from app.commission_rows(c.month) where staff_id = c.staff_id;
  insert into app.commission (staff_id, sale_id, month, devices, cents, kind, payout_id, note)
  values (c.staff_id, c.sale_id, app.commission_month_open(date_trunc('month', now() at time zone 'America/Toronto')::date), 0,
    -least(round(c.devices * coalesce(v_rate, 0) * (-new.amount_cents)::numeric / greatest(v_paid, 1))::integer, c.devices * coalesce(v_rate, 0)), 'taken_back', new.id, 'Payout corrected down') on conflict do nothing;
  return new;
end $$;
create trigger payout_commission after insert or update of status on app.payout for each row execute function app.commission_on_correction();

-- The month's rate by tier: each person's earned devices in the month set their per-device amount for all of them.
create function app.commission_rows(p_month date) returns table (staff_id uuid, name text, devices integer, per_device integer, cents integer, taken_back integer)
language sql stable security definer set search_path = app as $$
  with x as (select c.staff_id, coalesce(sum(c.devices) filter (where kind = 'earned'), 0)::integer dev, coalesce(sum(c.cents) filter (where kind = 'taken_back'), 0)::integer back
    from app.commission c where c.month = p_month group by c.staff_id)
  select x.staff_id, s.name, x.dev, t.per_device_cents, (x.dev * t.per_device_cents + x.back)::integer, x.back
  from x join app.staff s on s.id = x.staff_id
  cross join lateral (select per_device_cents from app.commission_tier where min_devices <= coalesce(x.dev, 0) order by min_devices desc limit 1) t $$;
create function app.commissions_view(p jsonb) returns jsonb language sql stable security definer set search_path = app as $$
  with m as (select coalesce(nullif(p ->> 'month', '')::date, date_trunc('month', now() at time zone 'America/Toronto')::date) mm)
  select jsonb_build_object('month', (select mm from m), 'locked', exists (select 1 from app.commission_month where month = (select mm from m)),
    'rows', coalesce((select jsonb_agg(to_jsonb(r) order by r.cents desc) from app.commission_rows((select mm from m)) r where app.staff_role_now() = 'admin' or r.staff_id = app.staff_now()), '[]'),
    'tiers', (select jsonb_agg(jsonb_build_object('min_devices', min_devices, 'per_device_cents', per_device_cents) order by min_devices) from app.commission_tier),
    'lines', coalesce((select jsonb_agg(jsonb_build_object('sale_code', s.code, 'sale_id', s.id, 'devices', c.devices, 'cents', c.cents, 'kind', c.kind, 'note', c.note, 'at', c.created_at) order by c.created_at desc)
      from app.commission c join app.sale s on s.id = c.sale_id where c.month = (select mm from m) and c.staff_id = coalesce(nullif(p ->> 'staff_id', '')::uuid, app.staff_now())), '[]')) $$;
create function app.commission_lock(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
declare v_month date := (p ->> 'month')::date; r record;
begin
  if v_month is null or extract(day from v_month) <> 1 or v_month >= date_trunc('month', now() at time zone 'America/Toronto')::date then raise exception 'Lock a month that has ended.' using errcode = 'P0001'; end if;
  insert into app.commission_month (month, locked_by) values (v_month, app.staff_now()) on conflict do nothing;
  if not found then raise exception 'That month is already locked.' using errcode = 'P0001'; end if;
  for r in select x.*, s.email from app.commission_rows(v_month) x join app.staff s on s.id = x.staff_id loop
    perform app.notify('staff_commission_statement', r.email, jsonb_build_object('first_name', app.first_name(r.name), 'month_label', to_char(v_month, 'FMMonth YYYY'), 'devices', r.devices::text,
      'per_device', app.money(r.per_device), 'amount', app.money(r.cents), 'taken_back', app.money(-r.taken_back), 'has_taken_back', r.taken_back < 0), 'commission:' || v_month || ':' || r.staff_id);
  end loop;
  insert into app.audit_log (actor, action, subject, detail) values (app.staff_now()::text, 'commission_lock', v_month::text, '{}');
  return jsonb_build_object('ok', true);
end $$;
create function app.commission_tier_set(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
begin
  if (p ->> 'min_devices') !~ '^[0-9]{1,4}$' or (p ->> 'per_device_cents') !~ '^[0-9]{1,5}$' then raise exception 'Give the devices in the month and the amount per device.' using errcode = 'P0001'; end if;
  insert into app.commission_tier values ((p ->> 'min_devices')::integer, (p ->> 'per_device_cents')::integer) on conflict (min_devices) do update set per_device_cents = excluded.per_device_cents;
  insert into app.audit_log (actor, action, subject, detail) values (app.staff_now()::text, 'commission_tier_set', p ->> 'min_devices', p);
  return jsonb_build_object('ok', true);
end $$;

-- ------------------------------------------------------------------ KPIs, targets, scorecards and working mode
create table app.kpi_target (
  kpi       text primary key,
  role      text not null check (role in ('sales', 'intake', 'finance')),
  label     text not null,
  unit      text not null,
  target    numeric not null,
  higher_is_better boolean not null
);
alter table app.kpi_target enable row level security;
revoke all on app.kpi_target from public, anon, authenticated;
-- your default, confirm
insert into app.kpi_target values
  ('sales_first_reply_min', 'sales', 'First reply to a new lead (median minutes)', 'min', 30, false),
  ('sales_won_pct', 'sales', 'Leads that became a paid sale', '%', 25, true),
  ('sales_devices_paid', 'sales', 'Devices paid on your sales', 'devices', 50, true),
  ('sales_touches', 'sales', 'Calls, emails and notes on leads', 'touches', 200, true),
  ('intake_graded', 'intake', 'Devices inspected', 'devices', 120, true),
  ('intake_hours_to_grade', 'intake', 'Arrival to inspection (median hours)', 'h', 24, false),
  ('finance_sent_on_time_pct', 'finance', 'Payouts sent by their due time', '%', 95, true),
  ('finance_hours_to_send', 'finance', 'Due to sent (median hours)', 'h', 8, false);
create table app.staff_mode (
  staff_id uuid not null references app.staff (id) on delete cascade,
  day      date not null,
  mode     text not null check (mode in ('office', 'remote', 'off')),
  primary key (staff_id, day)
);
alter table app.staff_mode enable row level security;
revoke all on app.staff_mode from public, anon, authenticated;

create function app.kpi_values(p_staff uuid, p_from date, p_to date) returns jsonb
language sql stable security definer set search_path = app as $$
  with st as (select * from app.staff where id = p_staff), r as (select tstzrange(p_from::timestamp at time zone 'America/Toronto', (p_to + 1)::timestamp at time zone 'America/Toronto') w)
  select jsonb_build_object(
    'sales_first_reply_min', (select round(percentile_cont(0.5) within group (order by extract(epoch from l.first_reply_at - l.created_at) / 60)::numeric) from app.lead l, r where l.owner_id = p_staff and l.first_reply_at is not null and l.created_at <@ r.w),
    'sales_won_pct', (select case when count(*) = 0 then null else round(100.0 * count(*) filter (where exists (select 1 from app.sale s where s.lead_id = l.id and s.status = 'paid_out')) / count(*)) end from app.lead l, r where l.owner_id = p_staff and l.created_at <@ r.w),
    'sales_devices_paid', (select count(*) from app.sale_device d join app.sale s on s.id = d.sale_id, r where s.owner_id = p_staff and s.status = 'paid_out' and s.paid_at <@ r.w and not d.missing),
    'sales_touches', (select count(*) from app.lead_note n, r where n.author = p_staff and n.at <@ r.w),
    'intake_graded', (select count(*) from app.sale_device d, r where d.graded_by = p_staff and d.graded_at <@ r.w),
    'intake_hours_to_grade', (select round(percentile_cont(0.5) within group (order by extract(epoch from d.graded_at - s.received_at) / 3600)::numeric, 1) from app.sale_device d join app.sale s on s.id = d.sale_id, r where d.graded_by = p_staff and d.graded_at <@ r.w and s.received_at is not null),
    'finance_sent_on_time_pct', (select case when count(*) = 0 then null else round(100.0 * count(*) filter (where y.sent_at <= y.due_at) / count(*)) end from app.payout y, r where y.sent_by = p_staff and y.sent_at <@ r.w),
    'finance_hours_to_send', (select round(percentile_cont(0.5) within group (order by extract(epoch from y.sent_at - y.created_at) / 3600)::numeric, 1) from app.payout y, r where y.sent_by = p_staff and y.sent_at <@ r.w)) $$;
create function app.scorecard(p jsonb) returns jsonb
language sql stable security definer set search_path = app as $$
  with who as (select * from app.staff where id = case when app.staff_role_now() = 'admin' and nullif(p ->> 'staff_id', '') is not null then (p ->> 'staff_id')::uuid else app.staff_now() end),
    m as (select coalesce(nullif(p ->> 'month', '')::date, date_trunc('month', now() at time zone 'America/Toronto')::date) f), v as (select app.kpi_values((select id from who), (select f from m), ((select f from m) + interval '1 month' - interval '1 day')::date) j)
  select jsonb_build_object('name', (select name from who), 'role', (select role from who), 'month', (select f from m), 'mode_today', (select mode from app.staff_mode where staff_id = (select id from who) and day = app.today_toronto()),
    'rows', coalesce((select jsonb_agg(jsonb_build_object('kpi', k.kpi, 'label', k.label, 'unit', k.unit, 'target', k.target, 'value', v.j -> k.kpi,
      'met', case when v.j -> k.kpi = 'null'::jsonb then null when k.higher_is_better then (v.j ->> k.kpi)::numeric >= k.target else (v.j ->> k.kpi)::numeric <= k.target end) order by k.kpi)
      from app.kpi_target k, v where k.role = (select role from who) or (select role from who) = 'admin'), '[]')) $$;
create function app.kpi_board(p jsonb) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object('targets', (select jsonb_agg(to_jsonb(k) order by k.role, k.kpi) from app.kpi_target k),
    'people', coalesce((select jsonb_agg(app.scorecard(jsonb_build_object('staff_id', s.id, 'month', p ->> 'month')) order by s.role, s.name) from app.staff s where s.active and s.role in ('sales', 'intake', 'finance')), '[]')) $$;
create function app.kpi_target_set(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
begin
  if (p ->> 'target') !~ '^[0-9]+(\.[0-9]+)?$' then raise exception 'The target is a number.' using errcode = 'P0001'; end if;
  update app.kpi_target set target = (p ->> 'target')::numeric where kpi = p ->> 'kpi';
  if not found then raise exception 'That measure was not found.' using errcode = 'P0001'; end if;
  insert into app.audit_log (actor, action, subject, detail) values (app.staff_now()::text, 'kpi_target_set', p ->> 'kpi', p);
  return jsonb_build_object('ok', true);
end $$;
create function app.staff_mode_set(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
begin
  if p ->> 'mode' not in ('office', 'remote', 'off') then raise exception 'Choose office, remote or off.' using errcode = 'P0001'; end if;
  insert into app.staff_mode (staff_id, day, mode) values (app.staff_now(), app.today_toronto(), p ->> 'mode') on conflict (staff_id, day) do update set mode = excluded.mode;
  perform app.live_bump(array['activity']);
  return jsonb_build_object('ok', true);
end $$;

-- ------------------------------------------------------------------ expenses and the company statement
create table app.gl_account (code text primary key check (code ~ '^[0-9]{4}$'), name text not null);
insert into app.gl_account values ('4000', 'Device resale income'), ('5000', 'Devices bought (payouts to sellers)'), ('5010', 'Bonuses paid to sellers'), ('5100', 'Shipping and courier'),
  ('5200', 'Repairs and parts'), ('6000', 'Advertising and marketing'), ('6010', 'Referral partner commissions'), ('6100', 'Staff wages and commissions'), ('6200', 'Software and services'),
  ('6300', 'Rent and office'), ('6400', 'Bank and payment fees'), ('6900', 'Other expenses');
create table app.expense_category (slug text primary key, label text not null, gl_code text not null references app.gl_account (code), sort integer not null default 0);
create index expense_category_gl on app.expense_category (gl_code);
insert into app.expense_category values ('shipping', 'Shipping labels and courier pickups', '5100', 1), ('repairs', 'Repairs and parts', '5200', 2), ('advertising', 'Advertising', '6000', 3),
  ('wages', 'Wages', '6100', 4), ('software', 'Software and services', '6200', 5), ('rent', 'Rent and office', '6300', 6), ('bank', 'Bank fees', '6400', 7), ('other', 'Other', '6900', 8);
create table app.expense (
  id           uuid primary key default gen_random_uuid(),
  spent_on     date not null,
  category     text not null references app.expense_category (slug),
  amount_cents integer not null check (amount_cents > 0 and amount_cents <= 100000000),
  vendor       text not null check (length(vendor) between 2 and 120),
  note         text check (note is null or length(note) <= 300),
  created_by   uuid references app.staff (id) on delete set null,
  created_at   timestamptz not null default now()
);
create index expense_spent on app.expense (spent_on);
create index expense_category_ix on app.expense (category);
create index expense_by on app.expense (created_by);
create table app.company_statement (
  month        date primary key check (extract(day from month) = 1),
  lines        jsonb not null,
  status       text not null default 'draft' check (status in ('draft', 'final')),
  built_at     timestamptz not null default now(),
  finalised_at timestamptz,
  finalised_by uuid references app.staff (id) on delete set null
);
create index company_statement_by on app.company_statement (finalised_by);
alter table app.gl_account enable row level security; alter table app.expense_category enable row level security; alter table app.expense enable row level security; alter table app.company_statement enable row level security;
revoke all on app.gl_account, app.expense_category, app.expense, app.company_statement from public, anon, authenticated;

create function app.expense_add(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
declare v_on date := nullif(p ->> 'spent_on', '')::date;
begin
  if v_on is null or v_on > current_date then raise exception 'Give the date it was paid (not in the future).' using errcode = 'P0001'; end if;
  if exists (select 1 from app.company_statement where month = date_trunc('month', v_on)::date and status = 'final') then raise exception 'That month''s statement is final. Add it to this month with a note.' using errcode = 'P0001'; end if;
  if (p ->> 'amount_cents') !~ '^[0-9]+$' or (p ->> 'amount_cents')::integer <= 0 then raise exception 'Give the amount in dollars.' using errcode = 'P0001'; end if;
  if not exists (select 1 from app.expense_category where slug = p ->> 'category') then raise exception 'Choose a category.' using errcode = 'P0001'; end if;
  if length(trim(coalesce(p ->> 'vendor', ''))) < 2 then raise exception 'Who was paid?' using errcode = 'P0001'; end if;
  insert into app.expense (spent_on, category, amount_cents, vendor, note, created_by) values (v_on, p ->> 'category', (p ->> 'amount_cents')::integer, trim(p ->> 'vendor'), nullif(trim(p ->> 'note'), ''), app.staff_now());
  return jsonb_build_object('ok', true);
end $$;
create function app.expense_remove(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
declare e app.expense;
begin
  select * into e from app.expense where id = (p ->> 'id')::uuid;
  if e.id is null then raise exception 'That expense was not found.' using errcode = 'P0001'; end if;
  if exists (select 1 from app.company_statement where month = date_trunc('month', e.spent_on)::date and status = 'final') then raise exception 'That month''s statement is final.' using errcode = 'P0001'; end if;
  delete from app.expense where id = e.id;
  insert into app.audit_log (actor, action, subject, detail) values (app.staff_now()::text, 'expense_remove', e.id::text, to_jsonb(e));
  return jsonb_build_object('ok', true);
end $$;

-- The lines of one month, each with its ledger account: money in (shop sales), money out (payouts, bonuses inside
-- them shown apart, partner commissions paid, staff commissions earned, expenses by category).
create function app.statement_lines(p_month date) returns jsonb
language sql stable security definer set search_path = app as $$
  with w as (select p_month f, (p_month + interval '1 month')::date t, tstzrange(p_month::timestamp at time zone 'America/Toronto', (p_month + interval '1 month')::timestamp at time zone 'America/Toronto') r)
  select jsonb_build_object('month', p_month, 'lines', coalesce(jsonb_agg(x order by x ->> 'gl'), '[]'), 'in_cents', coalesce(sum((x ->> 'cents')::bigint) filter (where x ->> 'side' = 'in'), 0),
    'out_cents', coalesce(sum((x ->> 'cents')::bigint) filter (where x ->> 'side' = 'out'), 0)) from (
    select jsonb_build_object('gl', '4000', 'label', 'Devices sold in the shop', 'side', 'in', 'cents', coalesce(sum(price_cents), 0), 'count', count(*)) x from app.resale_item, w where status = 'sold' and sold_at <@ w.r
    union all select jsonb_build_object('gl', '5000', 'label', 'Payouts to sellers for devices', 'side', 'out', 'cents', coalesce(sum(y.amount_cents), 0) - coalesce(sum(s.bonus_cents) filter (where y.kind = 'payout'), 0), 'count', count(*))
      from app.payout y join app.sale s on s.id = y.sale_id, w where y.status = 'sent' and y.sent_at <@ w.r
    union all select jsonb_build_object('gl', '5010', 'label', 'Bonuses paid on top of offers', 'side', 'out', 'cents', coalesce(sum(s.bonus_cents), 0), 'count', count(*) filter (where s.bonus_cents > 0))
      from app.payout y join app.sale s on s.id = y.sale_id, w where y.status = 'sent' and y.kind = 'payout' and y.sent_at <@ w.r
    union all select jsonb_build_object('gl', '6010', 'label', 'Referral partner commissions paid', 'side', 'out', 'cents', coalesce(sum(cents), 0), 'count', count(*)) from app.partner_earning, w where paid_at <@ w.r
    union all select jsonb_build_object('gl', '6100', 'label', 'Sales commissions for the month', 'side', 'out', 'cents', coalesce((select sum(cents) from app.commission_rows(p_month)), 0), 'count', (select count(*) from app.commission_rows(p_month)))
    union all select jsonb_build_object('gl', c.gl_code, 'label', c.label, 'side', 'out', 'cents', sum(e.amount_cents), 'count', count(*)) from app.expense e join app.expense_category c on c.slug = e.category, w
      where e.spent_on >= w.f and e.spent_on < w.t group by c.gl_code, c.label) q $$;
create function app.statement_build(p_month date) returns void language sql security definer set search_path = app as $$
  insert into app.company_statement (month, lines) values (p_month, app.statement_lines(p_month))
  on conflict (month) do update set lines = excluded.lines, built_at = now() where app.company_statement.status = 'draft' $$;
-- The monthly job: on the set day, last month's draft and a To do for Admin to check and finalise it.
create function app.statement_draft_job() returns jsonb
language plpgsql security definer set search_path = app as $$
declare v_month date := (date_trunc('month', now() at time zone 'America/Toronto') - interval '1 month')::date;
begin
  if extract(day from now() at time zone 'America/Toronto') < app.setting_num('statement_draft_day', 1) or exists (select 1 from app.company_statement where month = v_month) then return jsonb_build_object('built', false); end if;
  perform app.statement_build(v_month);
  insert into app.todo (title, due, priority, source, kind, role, url) values ('Check and finalise the company statement for ' || to_char(v_month, 'FMMonth YYYY'), app.today_toronto() + 3, 2, 'statement:' || v_month, 'task', 'admin', '/admin/money?month=' || v_month) on conflict do nothing;
  perform app.notify_staff('staff_company_statement_ready', array['admin'], jsonb_build_object('month_label', to_char(v_month, 'FMMonth YYYY'), 'month', v_month::text), 'The company statement draft is ready', '/admin/money?month=' || v_month, 'normal', 'statement:' || v_month);
  return jsonb_build_object('built', true);
end $$;
create function app.money_view(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare v_month date := coalesce(nullif(p ->> 'month', '')::date, date_trunc('month', now() at time zone 'America/Toronto')::date); st app.company_statement;
begin
  select * into st from app.company_statement where month = v_month;
  return jsonb_build_object('month', v_month, 'status', coalesce(st.status, 'live'), 'statement', coalesce(st.lines, app.statement_lines(v_month)), 'finalised_at', st.finalised_at,
    'expenses', coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'spent_on', e.spent_on, 'category', c.label, 'gl', c.gl_code, 'amount_cents', e.amount_cents, 'vendor', e.vendor, 'note', e.note) order by e.spent_on desc, e.created_at desc)
      from app.expense e join app.expense_category c on c.slug = e.category where e.spent_on >= v_month and e.spent_on < v_month + interval '1 month'), '[]'),
    'categories', (select jsonb_agg(jsonb_build_object('slug', slug, 'label', label) order by sort) from app.expense_category),
    'months', (select coalesce(jsonb_agg(jsonb_build_object('month', month, 'status', status) order by month desc), '[]') from app.company_statement));
end $$;
create function app.statement_finalise(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
declare v_month date := (p ->> 'month')::date;
begin
  if v_month is null or v_month >= date_trunc('month', now() at time zone 'America/Toronto')::date then raise exception 'Finalise a month that has ended.' using errcode = 'P0001'; end if;
  perform app.statement_build(v_month);
  update app.company_statement set status = 'final', finalised_at = now(), finalised_by = app.staff_now() where month = v_month and status = 'draft';
  if not found then raise exception 'That month is already final.' using errcode = 'P0001'; end if;
  update app.todo set done_at = now() where source = 'statement:' || v_month and done_at is null;
  insert into app.audit_log (actor, action, subject, detail) values (app.staff_now()::text, 'statement_finalise', v_month::text, '{}');
  return jsonb_build_object('ok', true);
end $$;

-- ------------------------------------------------------------------ the staff assistant
create function app.assistant_context(p_staff uuid) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object('role', case when s.owner then 'admin' else s.role end, 'name', coalesce(s.greeting_name, app.first_name(s.name)),
    'guides', (select coalesce(jsonb_agg(jsonb_build_object('title', gs.title, 'slug', gs.slug, 'portal', gs.portal, 'body', left(gs.body_md, 1500)) order by gs.portal, gs.sort), '[]')
      from app.guide_section gs where gs.portal in ('staff', 'admin') and (gs.portal = 'staff' or s.role = 'admin' or s.owner))) from app.staff s where s.id = p_staff and s.active $$;

-- ------------------------------------------------------------------ seller rewards
alter table app.seller add column birth_md text check (birth_md is null or birth_md ~ '^(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$'), add column reward_tier text not null default 'member';
create table app.reward_tier (
  slug        text primary key,
  label       text not null,
  min_devices integer not null unique,
  rank        integer not null unique
);
alter table app.reward_tier enable row level security;
revoke all on app.reward_tier from public, anon, authenticated;
-- your default, confirm: devices sold to us in 24 months
insert into app.reward_tier values ('member', 'Member', 0, 1), ('gold', 'Gold', 3, 2), ('platinum', 'Platinum', 6, 3), ('diamond', 'Diamond', 12, 4);
alter table app.seller add constraint seller_reward_tier_fkey foreign key (reward_tier) references app.reward_tier (slug);
create index seller_reward_tier on app.seller (reward_tier);
alter table app.bonus_code drop constraint bonus_code_source_check;
alter table app.bonus_code add constraint bonus_code_source_check check (source in ('game', 'manual', 'partner', 'comeback', 'rewards'));
create table app.reward_given (
  seller_id uuid not null references app.seller (id) on delete cascade,
  kind      text not null check (kind in ('birthday', 'holiday', 'tier')),
  year      integer not null,
  code      text not null references app.bonus_code (code) on delete cascade,
  at        timestamptz not null default now(),
  primary key (seller_id, kind, year)
);
create index reward_given_code on app.reward_given (code);
alter table app.reward_given enable row level security;
revoke all on app.reward_given from public, anon, authenticated;
insert into app.notification_type (code, audience, category, label, notice_title, notice_body, notice_link) values
  ('rewards_tier_up', 'seller', 'transactional', 'Rewards tier reached', 'You reached {tier_label}', 'Thanks for selling with us. {perk_text}', '/account/rewards'),
  ('rewards_bonus', 'seller', 'transactional', 'Rewards bonus', 'A bonus for you: {bonus}', '{reason_text} Code {bonus_code}, good until {code_valid_until}.', '/account/rewards');

create function app.reward_devices(p_seller uuid) returns integer language sql stable security definer set search_path = app as $$
  select count(*)::integer from app.sale_device d join app.sale s on s.id = d.sale_id where s.seller_id = p_seller and s.status = 'paid_out' and s.paid_at > now() - interval '24 months' and not d.missing $$;
create function app.reward_perk(p_tier text) returns text language sql stable set search_path = app as $$
  select case p_tier when 'diamond' then 'You get a bonus of ' || app.money(2 * app.setting_num('rewards_birthday_cents', 1000)::integer) || ' on your birthday and in the holiday season.'
    when 'platinum' then 'You get a bonus of ' || app.money(app.setting_num('rewards_birthday_cents', 1000)::integer) || ' on your birthday and in the holiday season.'
    when 'gold' then 'Sell ' || ((select min_devices from app.reward_tier where slug = 'platinum') - 0) || ' devices in two years to reach Platinum and a birthday bonus.' else '' end $$;
create function app.reward_code(s app.seller, p_kind text, p_cents integer, p_reason text) returns void
language plpgsql security definer set search_path = app as $$
declare v_code text; v_days integer := app.setting_num('rewards_code_days', 60)::integer;
begin
  if exists (select 1 from app.reward_given where seller_id = s.id and kind = p_kind and year = extract(year from now())::integer) then return; end if;
  v_code := app.bonus_code_new(p_cents, 0, 'rewards', s.email, v_days, initcap(p_kind) || ' bonus');
  insert into app.reward_given (seller_id, kind, year, code) values (s.id, p_kind, extract(year from now())::integer, v_code);
  perform app.notify('rewards_bonus', s.email, jsonb_build_object('first_name', app.first_name(s.name), 'bonus', app.money(p_cents), 'bonus_code', v_code, 'reason_text', p_reason,
    'code_valid_until', to_char((now() + make_interval(days => v_days)) at time zone 'America/Toronto', 'FMMonth FMDD')), 'reward:' || s.id || ':' || p_kind || ':' || extract(year from now()));
end $$;
-- The daily rewards job: tiers move with devices sold; birthday and holiday bonuses for the top two tiers.
create function app.rewards_tick() returns jsonb
language plpgsql security definer set search_path = app as $$
declare s app.seller; v_tier text; v_up integer := 0; v_given integer := 0; v_base integer := app.setting_num('rewards_birthday_cents', 1000)::integer;
  v_md text := to_char(now() at time zone 'America/Toronto', 'MM-DD');
begin
  if not app.setting_bool('rewards_on', true) then return jsonb_build_object('off', true); end if;
  for s in select * from app.seller where deleted_at is null and (reward_tier <> 'member' or exists (select 1 from app.sale x where x.seller_id = seller.id and x.status = 'paid_out')) loop
    select slug into v_tier from app.reward_tier where min_devices <= app.reward_devices(s.id) order by rank desc limit 1;
    if v_tier is distinct from s.reward_tier then
      update app.seller set reward_tier = v_tier where id = s.id;
      if (select rank from app.reward_tier where slug = v_tier) > (select rank from app.reward_tier where slug = s.reward_tier) then
        perform app.notify('rewards_tier_up', s.email, jsonb_build_object('first_name', app.first_name(s.name), 'tier_label', (select label from app.reward_tier where slug = v_tier), 'perk_text', app.reward_perk(v_tier)), 'tier:' || s.id || ':' || v_tier);
        v_up := v_up + 1;
      end if;
      s.reward_tier := v_tier;
    end if;
    if s.reward_tier in ('platinum', 'diamond') then
      if s.birth_md = v_md then perform app.reward_code(s, 'birthday', v_base * case when s.reward_tier = 'diamond' then 2 else 1 end, 'Happy birthday from all of us. It is added to your next sale.'); v_given := v_given + 1; end if;
      if v_md = app.setting_text('rewards_holiday_day', '12-01') then
        perform app.reward_code(s, 'holiday', app.setting_num('rewards_holiday_cents', 1000)::integer * case when s.reward_tier = 'diamond' then 2 else 1 end, 'Happy holidays, and thank you for a year of selling with us. It is added to your next sale.'); v_given := v_given + 1;
      end if;
    end if;
  end loop;
  return jsonb_build_object('tier_changes', v_up, 'bonuses', v_given);
end $$;
create function app.seller_rewards(p_seller uuid) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object('tier', s.reward_tier, 'label', t.label, 'devices', app.reward_devices(s.id), 'birth_md', s.birth_md, 'perk', app.reward_perk(s.reward_tier),
    'next', (select jsonb_build_object('label', n.label, 'devices', n.min_devices) from app.reward_tier n where n.rank = t.rank + 1),
    'tiers', (select jsonb_agg(jsonb_build_object('label', label, 'min_devices', min_devices, 'perk', app.reward_perk(slug)) order by rank) from app.reward_tier),
    'codes', coalesce((select jsonb_agg(jsonb_build_object('code', b.code, 'cents', b.cents, 'expires_at', b.expires_at, 'used', b.uses >= b.max_uses, 'kind', g.kind) order by g.at desc)
      from app.reward_given g join app.bonus_code b on b.code = g.code where g.seller_id = s.id), '[]'))
  from app.seller s join app.reward_tier t on t.slug = s.reward_tier where s.id = p_seller and s.deleted_at is null $$;
create function app.seller_birthday_set(p_seller uuid, p_md text) returns void
language plpgsql security definer set search_path = app as $$
begin
  if p_md is not null and p_md !~ '^(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$' then raise exception 'Choose the month and the day.' using errcode = 'P0001'; end if;
  update app.seller set birth_md = p_md where id = p_seller and deleted_at is null and (birth_md is null or p_md is null);
  if not found then raise exception 'Your birthday is already saved. Write to us to change it.' using errcode = 'P0001'; end if;
end $$;

insert into app.door_route (route, fn, roles, refusal) values
  ('staff_read:commissions_view', 'app.commissions_view', array['sales'], 'This is for Sales and administrators.'),
  ('admin_do:commission_lock', 'app.commission_lock', null, null),
  ('admin_do:commission_tier_set', 'app.commission_tier_set', null, null),
  ('staff_read:scorecard', 'app.scorecard', null, null),
  ('admin_read:kpi_board', 'app.kpi_board', null, null),
  ('admin_do:kpi_target_set', 'app.kpi_target_set', null, null),
  ('staff_do:staff_mode_set', 'app.staff_mode_set', null, null),
  ('staff_read:money_view', 'app.money_view', array['finance'], 'This is for Finance and administrators.'),
  ('staff_do:expense_add', 'app.expense_add', array['finance'], 'This is for Finance and administrators.'),
  ('staff_do:expense_remove', 'app.expense_remove', array['finance'], 'This is for Finance and administrators.'),
  ('admin_do:statement_finalise', 'app.statement_finalise', null, null);

revoke all on function app.commission_month_open(date), app.commission_on_sale(), app.commission_on_correction(), app.commission_rows(date), app.commissions_view(jsonb), app.commission_lock(jsonb), app.commission_tier_set(jsonb), app.kpi_values(uuid, date, date),
  app.scorecard(jsonb), app.kpi_board(jsonb), app.kpi_target_set(jsonb), app.staff_mode_set(jsonb), app.expense_add(jsonb), app.expense_remove(jsonb), app.statement_lines(date), app.statement_build(date), app.statement_draft_job(),
  app.money_view(jsonb), app.statement_finalise(jsonb), app.assistant_context(uuid), app.reward_devices(uuid), app.reward_perk(text), app.reward_code(app.seller, text, integer, text), app.rewards_tick(), app.seller_rewards(uuid),
  app.seller_birthday_set(uuid, text) from public, anon, authenticated;
grant execute on function app.statement_draft_job(), app.assistant_context(uuid), app.rewards_tick(), app.seller_rewards(uuid), app.seller_birthday_set(uuid, text), app.statement_lines(date) to service_role;
update app.schema_marker set version = 45, applied_at = now();
