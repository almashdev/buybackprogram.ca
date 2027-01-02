-- 0184: partner statements and the weekly payout run (almash REQ-150). See docs/changes/2027-01-02-0184_payout_run.md.
--   1. A partner gets one statement a month: drafted by the tick, checked by Finance, approved by an Admin who did not check it.
--      Each earning is on one statement. What is under the minimum is carried to the next one. What is not settled yet waits and is shown.
--   2. One run collects what is due to sellers, partners and staff. Finance prepares it, an Admin who did not prepare it approves it once.
--      Each payment then goes through the function that always paid it (payout_send, partner_pay, commission_pay) with all its rules.
-- Nothing goes to old rows: no email, notice or alert is made here. No money moves here.
-- locks-ok: new tables, and triggers on small tables.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

insert into app.setting (key, value, label, grp, is_public) values
  ('partner_statement_day', '3', 'Day of the month on which last month''s partner statements are drafted for Finance (1 to 28)', 'partners', false),
  ('partner_min_payout_cents', '2500', 'Smallest amount a partner statement pays, in cents. Less than this is carried to the next statement', 'partners', false),
  ('payout_run_on', 'true', 'Collect a payout run by itself every week (Finance can start one on any day)', 'payout', false),
  ('payout_run_day', '1', 'Day of the week for the payout run (1 is Monday, 7 is Sunday)', 'payout', false);
insert into app.notification_type (code, audience, category, label) values
  ('partner_statement_ready', 'seller', 'transactional', 'A partner''s monthly statement is approved'),
  ('staff_partner_statements', 'staff', 'staff', 'Partner statements to check or to approve'),
  ('staff_payout_run', 'staff', 'staff', 'The payout run: to check, to approve, to pay, or a payment that dropped out');
update app.notification_type set choice = 'money' where code = 'partner_statement_ready';
update app.notification_type set choice = 'staff_money' where code in ('staff_partner_statements', 'staff_payout_run');

-- ---------------------------------------------------------------- 1. partner statements
create table app.partner_statement (
  id              uuid primary key default gen_random_uuid(),
  partner_id      uuid not null references app.partner (id) on delete restrict,
  month           date not null check (extract(day from month) = 1),
  status          text not null default 'draft' check (status in ('draft', 'checked', 'approved', 'void')),
  earned_cents    integer not null default 0,
  correction_cents integer not null default 0,
  carried_cents   integer not null default 0,   -- what earlier statements carried in (below zero: the partner was paid too much)
  waiting_cents   integer not null default 0,   -- shown, not counted
  min_cents       integer not null default 0,
  net_cents       integer not null default 0,
  pay_cents       integer not null default 0 check (pay_cents >= 0),
  carried_out_cents integer not null default 0,
  made_at         timestamptz not null default now(),
  checked_by      uuid references app.staff (id) on delete restrict,
  checked_at      timestamptz,
  approved_by     uuid references app.staff (id) on delete restrict,
  approved_at     timestamptz,
  paid_by         uuid references app.staff (id) on delete restrict,
  paid_at         timestamptz,
  paid_ref        text,
  voided_by       uuid references app.staff (id) on delete restrict,
  voided_at       timestamptz,
  void_reason     text check (length(void_reason) between 5 and 300),
  check (net_cents = earned_cents + correction_cents + carried_cents and net_cents = pay_cents + carried_out_cents),
  check (approved_by is null or approved_by <> checked_by)
);
create unique index partner_statement_month on app.partner_statement (partner_id, month) where status <> 'void';
create unique index partner_statement_open on app.partner_statement (partner_id) where status in ('draft', 'checked');
create index partner_statement_partner on app.partner_statement (partner_id, month desc);
create index partner_statement_checked_by on app.partner_statement (checked_by);
create index partner_statement_approved_by on app.partner_statement (approved_by);
create index partner_statement_paid_by on app.partner_statement (paid_by);
create index partner_statement_voided_by on app.partner_statement (voided_by);

-- A correction is its own line, with its reason. It never changes an earning.
create table app.partner_correction (
  id          uuid primary key default gen_random_uuid(),
  partner_id  uuid not null references app.partner (id) on delete restrict,
  cents       integer not null check (cents <> 0 and abs(cents) <= 1000000),
  reason      text not null check (length(reason) between 5 and 200),
  made_by     uuid references app.staff (id) on delete restrict,
  made_at     timestamptz not null default now(),
  dropped_by  uuid references app.staff (id) on delete restrict,
  dropped_at  timestamptz,
  approved_at timestamptz,
  paid_at     timestamptz,
  paid_ref    text
);
create index partner_correction_partner on app.partner_correction (partner_id, made_at desc);
create index partner_correction_made_by on app.partner_correction (made_by);
create index partner_correction_dropped_by on app.partner_correction (dropped_by);

create table app.partner_statement_line (
  id            bigint generated always as identity primary key,
  statement_id  uuid not null references app.partner_statement (id) on delete restrict,
  kind          text not null check (kind in ('earning', 'correction', 'carried', 'waiting')),
  earning_id    uuid references app.partner_earning (id) on delete restrict,
  correction_id uuid references app.partner_correction (id) on delete restrict,
  from_id       uuid references app.partner_statement (id) on delete restrict,
  label         text not null,
  happened      date not null,
  cents         integer not null,
  why           text,
  live          boolean not null default true,      -- false once its statement is void: the earning is open for a new statement
  check (num_nonnulls(earning_id, correction_id, from_id) = 1)
);
create index partner_statement_line_statement on app.partner_statement_line (statement_id, id);
create index partner_statement_line_earning on app.partner_statement_line (earning_id);
create index partner_statement_line_correction on app.partner_statement_line (correction_id);
create index partner_statement_line_from on app.partner_statement_line (from_id);
-- each earning, correction and carried amount counts once
create unique index partner_statement_line_earning_once on app.partner_statement_line (earning_id) where live and kind = 'earning';
create unique index partner_statement_line_correction_once on app.partner_statement_line (correction_id) where live and kind = 'correction';
create unique index partner_statement_line_from_once on app.partner_statement_line (from_id) where live and kind = 'carried';

create function app.partner_statement_guard() returns trigger language plpgsql set search_path = app, pg_temp as $$
begin
  if tg_op = 'DELETE' then
    if old.status = 'draft' then return old; end if;
    raise exception 'A statement is kept. Void it instead.' using errcode = 'P0001';
  end if;
  if old.status in ('approved', 'void') and to_jsonb(new) - '{status,paid_by,paid_at,paid_ref,voided_by,voided_at,void_reason}'::text[] is distinct from to_jsonb(old) - '{status,paid_by,paid_at,paid_ref,voided_by,voided_at,void_reason}'::text[] then
    raise exception 'An approved statement does not change. Void it, or add a correction to the next one.' using errcode = 'P0001';
  end if;
  if (old.status = 'void' and new.status <> 'void') or (old.status = 'approved' and new.status not in ('approved', 'void')) or (old.paid_at is not null and to_jsonb(new) is distinct from to_jsonb(old)) then
    raise exception 'This statement is closed.' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger partner_statement_guard before update or delete on app.partner_statement for each row execute function app.partner_statement_guard();
create function app.partner_statement_line_guard() returns trigger language plpgsql set search_path = app, pg_temp as $$
declare v text := (select status from app.partner_statement where id = coalesce(new.statement_id, old.statement_id));
begin
  if tg_op = 'UPDATE' and v = 'void' and old.live and not new.live and to_jsonb(new) - 'live' = to_jsonb(old) - 'live' then return new; end if;
  if tg_op = 'UPDATE' or v in ('approved', 'void') then raise exception 'The lines of a statement do not change.' using errcode = 'P0001'; end if;
  return coalesce(new, old);
end $$;
create trigger partner_statement_line_guard before insert or update or delete on app.partner_statement_line for each row execute function app.partner_statement_line_guard();

-- Why an earning waits: the sale it came from is not settled. Empty when it can be paid.
create function app.partner_earning_wait(p_sale uuid) returns text language sql stable security definer set search_path = app, pg_temp as $$
  select case
    when (select y.status from app.payout y where y.sale_id = p_sale and y.kind = 'payout' and y.status <> 'void' order by y.created_at desc limit 1) <> 'sent' then 'The payment for this sale came back and is not settled yet'
    when exists (select 1 from app.payout y where y.sale_id = p_sale and y.kind = 'correction' and y.amount_cents < 0 and y.status not in ('sent', 'void')) then 'Money for this sale is still to come back to us' end $$;

-- What the next statement of a partner holds, from the earnings themselves. A draft always reads this, so it is never old.
create function app.partner_statement_calc(p_partner uuid, p_month date) returns table (kind text, earning_id uuid, correction_id uuid, from_id uuid, label text, happened date, cents integer, why text)
language sql stable security definer set search_path = app, pg_temp as $$
  select case when w.why is null then 'earning' else 'waiting' end, e.id, null::uuid, null::uuid,
      coalesce((select d.model_name from app.sale_device d where d.sale_id = e.sale_id order by d.n limit 1), 'A sale') || case when s.quantity > 1 then ' and ' || s.quantity - 1 || ' more' else '' end,
      (e.earned_at at time zone 'America/Toronto')::date, e.cents, w.why
    from app.partner_earning e join app.sale s on s.id = e.sale_id cross join lateral (select app.partner_earning_wait(e.sale_id) as why) w
   where e.partner_id = p_partner and e.paid_at is null and e.cents > 0 and (e.earned_at at time zone 'America/Toronto')::date < p_month + interval '1 month'
     and not exists (select 1 from app.partner_statement_line l where l.earning_id = e.id and l.kind = 'earning' and l.live)
  union all
  select 'correction', null, c.id, null, 'Correction: ' || c.reason, (c.made_at at time zone 'America/Toronto')::date, c.cents, null
    from app.partner_correction c where c.partner_id = p_partner and c.dropped_at is null and c.paid_at is null
     and not exists (select 1 from app.partner_statement_line l where l.correction_id = c.id and l.live)
  union all
  select 'carried', null, null, x.id, 'Carried from ' || to_char(x.month, 'FMMonth YYYY'), (x.approved_at at time zone 'America/Toronto')::date, x.carried_out_cents, null
    from app.partner_statement x where x.partner_id = p_partner and x.status = 'approved' and x.carried_out_cents <> 0
     and not exists (select 1 from app.partner_statement_line l where l.from_id = x.id and l.live) $$;
-- the least that is paid: an Admin's setting, and nothing is held back from a partner who is no longer active
create function app.partner_statement_min(p_partner uuid) returns integer language sql stable security definer set search_path = app, pg_temp as $$
  select case when active then greatest(app.setting_num('partner_min_payout_cents', 2500), 0)::integer else 0 end from app.partner where id = p_partner $$;
create function app.partner_statement_needed(p_partner uuid, p_month date) returns boolean language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(bool_or(kind in ('earning', 'correction')), false) or coalesce(sum(cents) filter (where kind = 'carried'), 0) >= greatest(app.partner_statement_min(p_partner), 1) from app.partner_statement_calc(p_partner, p_month) $$;

create function app.partner_statement_doc(s app.partner_statement) returns jsonb language plpgsql stable security definer set search_path = app, pg_temp as $$
declare j jsonb; v_min integer := s.min_cents; v_net integer;
begin
  if s.status = 'draft' then
    v_min := app.partner_statement_min(s.partner_id);
    select jsonb_build_object('lines', coalesce(jsonb_agg(jsonb_build_object('kind', kind, 'label', label, 'on', happened, 'cents', cents, 'why', why, 'correction', correction_id, 'earning', earning_id) order by array_position(array['carried', 'earning', 'correction', 'waiting'], kind), happened desc), '[]'::jsonb),
        'earned_cents', coalesce(sum(cents) filter (where kind = 'earning'), 0), 'correction_cents', coalesce(sum(cents) filter (where kind = 'correction'), 0), 'carried_cents', coalesce(sum(cents) filter (where kind = 'carried'), 0),
        'waiting_cents', coalesce(sum(cents) filter (where kind = 'waiting'), 0), 'net_cents', coalesce(sum(cents) filter (where kind <> 'waiting'), 0)) into j from app.partner_statement_calc(s.partner_id, s.month);
    v_net := (j ->> 'net_cents')::integer;
    j := j || jsonb_build_object('pay_cents', case when v_net > 0 and v_net >= v_min then v_net else 0 end, 'carried_out_cents', case when v_net > 0 and v_net >= v_min then 0 else v_net end);
  else
    j := jsonb_build_object('lines', (select coalesce(jsonb_agg(jsonb_build_object('kind', kind, 'label', label, 'on', happened, 'cents', cents, 'why', why, 'correction', correction_id, 'earning', earning_id) order by array_position(array['carried', 'earning', 'correction', 'waiting'], kind), happened desc), '[]'::jsonb) from app.partner_statement_line where statement_id = s.id),
      'earned_cents', s.earned_cents, 'correction_cents', s.correction_cents, 'carried_cents', s.carried_cents, 'waiting_cents', s.waiting_cents, 'net_cents', s.net_cents, 'pay_cents', s.pay_cents, 'carried_out_cents', s.carried_out_cents);
  end if;
  return j || jsonb_build_object('partner', (select name from app.partner where id = s.partner_id), 'month', s.month, 'status', s.status, 'min_cents', v_min, 'approved_at', s.approved_at, 'paid_at', s.paid_at, 'paid_ref', s.paid_ref);
end $$;

create function app.partner_statement_said(s app.partner_statement, p_what text, p_detail jsonb default '{}') returns void language plpgsql security definer set search_path = app, pg_temp as $$
begin
  insert into app.audit_log (actor, action, subject, detail) values (coalesce(app.staff_now()::text, 'tick'), 'partner_statement_' || p_what, s.id::text, jsonb_build_object('partner_id', s.partner_id, 'month', s.month, 'net_cents', s.net_cents, 'pay_cents', s.pay_cents) || p_detail);
  perform app.live_bump(array['payouts']);
end $$;
create function app.partner_statement_row(p_id uuid, p_status text, p_else text) returns app.partner_statement language plpgsql security definer set search_path = app, pg_temp as $$
declare s app.partner_statement;
begin
  select * into s from app.partner_statement where id = p_id for update;
  if s.id is null then raise exception 'That statement was not found.' using errcode = 'P0001'; end if;
  if s.status <> p_status then raise exception '%', p_else using errcode = 'P0001'; end if;
  return s;
end $$;

-- Last month's drafts. Made once a partner has something to pay or to carry, and no earlier statement is open.
create function app.partner_statement_draft(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v_month date := (date_trunc('month', now() at time zone 'America/Toronto') - interval '1 month')::date; n integer := 0;
begin
  delete from app.partner_statement s where s.status = 'draft' and not app.partner_statement_needed(s.partner_id, s.month);
  insert into app.partner_statement (partner_id, month) select pt.id, v_month from app.partner pt
    where not exists (select 1 from app.partner_statement s where s.partner_id = pt.id and (s.status in ('draft', 'checked') or (s.month = v_month and s.status <> 'void'))) and app.partner_statement_needed(pt.id, v_month)
    on conflict do nothing;
  get diagnostics n = row_count;
  if n > 0 then
    perform app.notify_staff('staff_partner_statements', array['finance'], jsonb_build_object('count', n::text, 'month_label', to_char(v_month, 'FMMonth YYYY'), 'to_approve', false), n || ' partner ' || case when n = 1 then 'statement' else 'statements' end || ' to check', '/staff/partner-statements?view=open', 'normal', 'partner-statements:' || v_month || ':' || extract(epoch from clock_timestamp())::bigint);
    perform app.live_bump(array['payouts']);
  end if;
  return jsonb_build_object('ok', true, 'made', n, 'said', case n when 0 then 'Nothing new to put on a statement.' when 1 then '1 statement drafted.' else n || ' statements drafted.' end);
end $$;
create function app.partner_statement_tick() returns jsonb language sql security definer set search_path = app, pg_temp as $$
  select case when extract(day from now() at time zone 'America/Toronto') >= least(greatest(app.setting_num('partner_statement_day', 3), 1), 28) then app.partner_statement_draft('{}'::jsonb) else jsonb_build_object('made', 0) end $$;

create function app.partner_correction_add(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v_partner uuid := (p ->> 'partner_id')::uuid; v_cents integer := (p ->> 'cents')::integer * case when p ->> 'way' = 'off' then -1 else 1 end; v_why text := regexp_replace(btrim(coalesce(p ->> 'reason', '')), '\s+', ' ', 'g'); v_id uuid;
begin
  perform 1 from app.partner where id = v_partner for update;
  if not found then raise exception 'Choose the partner.' using errcode = 'P0001'; end if;
  if v_cents is null or v_cents = 0 or abs(v_cents) > 1000000 then raise exception 'Enter the amount of the correction, $10,000 at most.' using errcode = 'P0001'; end if;
  if length(v_why) not between 5 and 200 then raise exception 'Say what it corrects, in 5 to 200 letters. The partner reads it.' using errcode = 'P0001'; end if;
  if exists (select 1 from app.partner_statement where partner_id = v_partner and status = 'checked') then raise exception 'This month''s statement is checked already. Send it back to draft first.' using errcode = 'P0001'; end if;
  if exists (select 1 from app.partner_correction where partner_id = v_partner and cents = v_cents and reason = v_why and dropped_at is null and made_at > now() - interval '1 minute') then return jsonb_build_object('ok', true, 'repeat', true); end if;
  insert into app.partner_correction (partner_id, cents, reason, made_by) values (v_partner, v_cents, v_why, app.staff_now()) returning id into v_id;
  insert into app.audit_log (actor, action, subject, detail) values (coalesce(app.staff_now()::text, 'system'), 'partner_correction_add', v_id::text, jsonb_build_object('partner_id', v_partner, 'cents', v_cents));
  perform app.live_bump(array['payouts']);
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;
create function app.partner_correction_drop(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare c app.partner_correction;
begin
  select * into c from app.partner_correction where id = (p ->> 'id')::uuid for update;
  if c.id is null or c.dropped_at is not null then raise exception 'That correction was not found.' using errcode = 'P0001'; end if;
  if c.approved_at is not null or exists (select 1 from app.partner_statement_line where correction_id = c.id) then raise exception 'This correction is on a statement already. Add one the other way instead.' using errcode = 'P0001'; end if;
  update app.partner_correction set dropped_at = now(), dropped_by = app.staff_now() where id = c.id;
  insert into app.audit_log (actor, action, subject, detail) values (coalesce(app.staff_now()::text, 'system'), 'partner_correction_drop', c.id::text, jsonb_build_object('cents', c.cents));
  perform app.live_bump(array['payouts']);
  return jsonb_build_object('ok', true);
end $$;

-- Finance: every line read and right. The lines are written down now, each earning on this statement only.
create function app.partner_statement_check(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare s app.partner_statement; d jsonb;
begin
  perform 1 from app.partner where id = (select partner_id from app.partner_statement where id = (p ->> 'id')::uuid) for update; -- the partner first, in every function: a void and the check of the next statement wait for each other
  s := app.partner_statement_row((p ->> 'id')::uuid, 'draft', 'This statement is not a draft any more.');
  perform 1 from app.partner_earning where partner_id = s.partner_id and paid_at is null order by id for update;
  d := app.partner_statement_doc(s);
  if not exists (select 1 from jsonb_array_elements(d -> 'lines') l where l ->> 'kind' <> 'waiting') then raise exception 'There is nothing to put on this statement yet.' using errcode = 'P0001'; end if;
  if p ? 'net_cents' and (p ->> 'net_cents')::integer is distinct from (d ->> 'net_cents')::integer then raise exception 'The amounts changed while you had it open. Look at it again, then check it.' using errcode = 'P0001'; end if;
  insert into app.partner_statement_line (statement_id, kind, earning_id, correction_id, from_id, label, happened, cents, why) select s.id, c.* from app.partner_statement_calc(s.partner_id, s.month) c;
  update app.partner_statement set status = 'checked', checked_by = app.staff_now(), checked_at = now(), earned_cents = (d ->> 'earned_cents')::integer, correction_cents = (d ->> 'correction_cents')::integer, carried_cents = (d ->> 'carried_cents')::integer,
    waiting_cents = (d ->> 'waiting_cents')::integer, min_cents = (d ->> 'min_cents')::integer, net_cents = (d ->> 'net_cents')::integer, pay_cents = (d ->> 'pay_cents')::integer, carried_out_cents = (d ->> 'carried_out_cents')::integer where id = s.id returning * into s;
  perform app.partner_statement_said(s, 'check');
  perform app.notify_staff('staff_partner_statements', array[]::text[], jsonb_build_object('count', '1', 'month_label', to_char(s.month, 'FMMonth YYYY'), 'to_approve', true, 'statement_id', s.id::text, 'partner_name', d ->> 'partner', 'amount', app.money_exact(s.pay_cents)),
    'A partner statement to approve: ' || (d ->> 'partner'), '/staff/partner-statements/' || s.id, 'normal', 'partner-statement-check:' || s.id || ':' || extract(epoch from clock_timestamp())::bigint);
  return jsonb_build_object('ok', true);
end $$;
create function app.partner_statement_reopen(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare s app.partner_statement := app.partner_statement_row((p ->> 'id')::uuid, 'checked', 'Only a checked statement goes back to draft.');
begin
  delete from app.partner_statement_line where statement_id = s.id;
  update app.partner_statement set status = 'draft', checked_by = null, checked_at = null, earned_cents = 0, correction_cents = 0, carried_cents = 0, waiting_cents = 0, min_cents = 0, net_cents = 0, pay_cents = 0, carried_out_cents = 0 where id = s.id returning * into s;
  perform app.partner_statement_said(s, 'reopen', jsonb_build_object('reason', left(btrim(coalesce(p ->> 'reason', '')), 300)));
  return jsonb_build_object('ok', true);
end $$;
-- An Admin who did not check it and made no correction on it. The partner is told. The money goes out with the next run.
create function app.partner_statement_approve(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare s app.partner_statement := app.partner_statement_row((p ->> 'id')::uuid, 'checked', 'This statement is not waiting for approval.'); pt app.partner; v_bad text; v_m text;
begin
  if app.role_now() is distinct from 'admin' then raise exception 'A partner statement is approved by an Admin.' using errcode = '42501'; end if;
  if s.checked_by = app.staff_now() then raise exception 'You checked this statement, so another Admin approves it.' using errcode = '42501'; end if;
  if exists (select 1 from app.partner_statement_line l join app.partner_correction c on c.id = l.correction_id where l.statement_id = s.id and c.made_by = app.staff_now()) then raise exception 'You made a correction on this statement, so another Admin approves it.' using errcode = '42501'; end if;
  select * into pt from app.partner where id = s.partner_id for update;
  select string_agg(l.label, ', ') into v_bad from app.partner_statement_line l join app.partner_earning e on e.id = l.earning_id where l.statement_id = s.id and l.kind = 'earning' and (e.paid_at is not null or app.partner_earning_wait(e.sale_id) is not null);
  if v_bad is not null then raise exception 'Since it was checked, this is not settled any more: %. Send it back to draft, then check it again.', v_bad using errcode = 'P0001'; end if;
  update app.partner_statement set status = 'approved', approved_by = app.staff_now(), approved_at = now() where id = s.id returning * into s;
  update app.partner_correction set approved_at = now() where approved_at is null and id in (select correction_id from app.partner_statement_line where statement_id = s.id);
  v_m := to_char(s.month, 'FMMonth YYYY');
  perform app.notify('partner_statement_ready', pt.contact_email, jsonb_build_object('partner_name', pt.name, 'partner_token', pt.token, 'month_label', v_m, 'pays', s.pay_cents > 0, 'amount', app.money_exact(s.pay_cents), 'carries', s.carried_out_cents > 0, 'carried', app.money_exact(abs(s.carried_out_cents)),
    'owes', s.carried_out_cents < 0, 'minimum', app.money_exact(s.min_cents), 'waits', s.waiting_cents > 0, 'waiting', app.money_exact(s.waiting_cents), 'changed', exists (select 1 from app.partner_statement where partner_id = s.partner_id and month = s.month and status = 'void' and approved_at is not null)), 'partner-statement:' || s.id);
  perform app.partner_statement_said(s, 'approve');
  return jsonb_build_object('ok', true);
end $$;
-- An approved statement that is wrong and not paid. Its lines go back and a new statement for the month is drafted.
create function app.partner_statement_void(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare s app.partner_statement; v_why text := btrim(coalesce(p ->> 'reason', ''));
begin
  if app.role_now() is distinct from 'admin' then raise exception 'A partner statement is voided by an Admin.' using errcode = '42501'; end if;
  perform 1 from app.partner where id = (select partner_id from app.partner_statement where id = (p ->> 'id')::uuid) for update;
  s := app.partner_statement_row((p ->> 'id')::uuid, 'approved', 'Only an approved statement is voided.');
  if s.paid_at is not null or exists (select 1 from app.partner_statement_line l join app.partner_statement x on x.id = l.statement_id where l.from_id = s.id and l.live) then raise exception 'This statement was paid, or a later one carries its amount. Add a correction to the next statement instead.' using errcode = 'P0001'; end if;
  if length(v_why) not between 5 and 300 then raise exception 'Say why it is void.' using errcode = 'P0001'; end if;
  update app.partner_statement set status = 'void', voided_by = app.staff_now(), voided_at = now(), void_reason = v_why where id = s.id returning * into s;
  update app.partner_statement_line set live = false where statement_id = s.id;
  insert into app.partner_statement (partner_id, month) values (s.partner_id, s.month) on conflict do nothing;
  perform app.partner_statement_said(s, 'void', jsonb_build_object('reason', v_why));
  return jsonb_build_object('ok', true);
end $$;

-- what is owed: earnings not paid, and the corrections an Admin approved
create function app.partner_owed(p_partner uuid) returns integer language sql stable security definer set search_path = app, pg_temp as $$
  select (coalesce((select sum(cents) from app.partner_earning where partner_id = p_partner and paid_at is null), 0) + coalesce((select sum(cents) from app.partner_correction where partner_id = p_partner and approved_at is not null and paid_at is null), 0))::integer $$;
create function app.partner_was_paid(p_partner uuid) returns integer language sql stable security definer set search_path = app, pg_temp as $$
  select (coalesce((select sum(cents) from app.partner_earning where partner_id = p_partner and paid_at is not null), 0) + coalesce((select sum(cents) from app.partner_correction where partner_id = p_partner and paid_at is not null), 0))::integer $$;
create function app.partner_to_pay(p_partner uuid) returns integer language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(sum(pay_cents), 0)::integer from app.partner_statement where partner_id = p_partner and status = 'approved' and paid_at is null $$;

create function app.partner_statements(p jsonb) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('me', app.staff_now(), 'min_cents', app.setting_num('partner_min_payout_cents', 2500), 'day', app.setting_num('partner_statement_day', 3),
    'totals', (select jsonb_build_object('draft', count(*) filter (where status = 'draft'), 'checked', count(*) filter (where status = 'checked'), 'to_pay_cents', coalesce(sum(pay_cents) filter (where status = 'approved' and paid_at is null), 0)) from app.partner_statement),
    'partners', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name) order by name), '[]'::jsonb) from app.partner),
    'rows', (select coalesce(jsonb_agg(app.partner_statement_doc(s) - 'lines' || jsonb_build_object('id', s.id, 'made_at', s.made_at) order by s.made_at desc, s.id), '[]'::jsonb)
      from (select * from app.partner_statement x where case coalesce(p ->> 'view', 'open') when 'open' then x.status in ('draft', 'checked') when 'pay' then x.status = 'approved' and x.paid_at is null and x.pay_cents > 0 when 'paid' then x.paid_at is not null else true end order by made_at desc, id limit 300) s)) $$;
create function app.partner_statement_get(p jsonb) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select app.partner_statement_doc(s) || jsonb_build_object('id', s.id, 'me', app.staff_now(), 'partner_id', s.partner_id, 'email', pt.contact_email, 'link', '/partner/' || pt.token,
    'checked_by', (select name from app.staff where id = s.checked_by), 'checked_id', s.checked_by, 'checked_at', s.checked_at, 'approved_by', (select name from app.staff where id = s.approved_by), 'paid_by', (select name from app.staff where id = s.paid_by),
    'void_reason', s.void_reason, 'voided_at', s.voided_at, 'my_correction', exists (select 1 from app.partner_statement_line l join app.partner_correction c on c.id = l.correction_id where l.statement_id = s.id and c.made_by = app.staff_now()),
    'sales', (select coalesce(jsonb_object_agg(e.id, jsonb_build_object('id', x.id, 'code', x.code)), '{}'::jsonb) from app.partner_earning e join app.sale x on x.id = e.sale_id where e.partner_id = s.partner_id),
    'others', (select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'month', o.month, 'status', o.status, 'pay_cents', o.pay_cents, 'paid_at', o.paid_at) order by o.month desc, o.made_at desc), '[]'::jsonb) from app.partner_statement o where o.partner_id = s.partner_id and o.id <> s.id))
  from app.partner_statement s join app.partner pt on pt.id = s.partner_id where s.id = case when p ->> 'id' ~ '^[0-9a-f-]{36}$' then (p ->> 'id')::uuid end $$;
-- the partner's own copy, by the private link: an approved statement only, with no id and no sale in it
create function app.partner_statement_own(s app.partner_statement) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select d - 'status' || jsonb_build_object('lines', (select coalesce(jsonb_agg(l - 'correction' - 'earning' order by n), '[]'::jsonb) from jsonb_array_elements(d -> 'lines') with ordinality q (l, n))) from (select app.partner_statement_doc(s) as d) x $$;
create function app.partner_statement_page(p_token text, p_month text) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select app.partner_statement_own(s) from app.partner_statement s join app.partner pt on pt.id = s.partner_id
   where pt.token = p_token and length(p_token) >= 32 and s.status = 'approved' and s.month = case when p_month ~ '^20[0-9]{2}-(0[1-9]|1[0-2])$' then (p_month || '-01')::date end $$;

select pg_temp.patch_fn(f::regprocedure, $o$(select coalesce(sum(cents), 0) from app.partner_earning e where e.partner_id = pt.id and e.paid_at is null)$o$, 'app.partner_owed(pt.id)') from unnest(array['app.partner_portal(text)', 'app.partners_list(jsonb)']) f;
select pg_temp.patch_fn(f::regprocedure, $o$(select coalesce(sum(cents), 0) from app.partner_earning e where e.partner_id = pt.id and e.paid_at is not null)$o$, 'app.partner_was_paid(pt.id)') from unnest(array['app.partner_portal(text)', 'app.partners_list(jsonb)']) f;
select pg_temp.patch_fn('app.partners_list(jsonb)'::regprocedure, $o$'owed_cents',$o$, $n$'to_pay_cents', app.partner_to_pay(pt.id), 'owed_cents',$n$);
select pg_temp.patch_fn('app.partner_portal(text)'::regprocedure, $o$    'earnings',$o$, $n$    'statements', (select coalesce(jsonb_agg(app.partner_statement_own(s) - 'partner' order by s.month desc), '[]'::jsonb) from (select * from app.partner_statement where partner_id = pt.id and status = 'approved' order by month desc limit 24) s),
    'earnings',$n$);

-- Paying a partner pays approved statements, each once, with everything they carried in.
-- Why an approved statement is not paid now: a sale on it, or on one it carries, came back or is not settled again since the approval.
create function app.partner_statement_wait(p_statement uuid) returns text language sql stable security definer set search_path = app, pg_temp as $$
  with recursive ch (id) as (select p_statement union select l.from_id from ch join app.partner_statement_line l on l.statement_id = ch.id and l.live and l.kind = 'carried')
  select string_agg(l.label || ': ' || w.why, '. ' order by l.label) from ch join app.partner_statement_line l on l.statement_id = ch.id and l.live and l.kind = 'earning' join app.partner_earning e on e.id = l.earning_id and e.paid_at is null
    cross join lateral (select app.partner_earning_wait(e.sale_id) as why) w where w.why is not null $$;
create or replace function app.partner_pay(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare s app.partner_statement; v_ref text := left(nullif(btrim(coalesce(p ->> 'reference', '')), ''), 80); v_ids uuid[]; v_sum bigint; v_part bigint; n integer := 0; v_runs uuid[];
begin
  if v_ref is null then raise exception 'The payment reference is required.' using errcode = 'P0001'; end if;
  for s in select * from app.partner_statement where partner_id = (p ->> 'id')::uuid and (p ->> 'statement' is null or id = (p ->> 'statement')::uuid) and status = 'approved' and paid_at is null and pay_cents > 0 order by month, id for update loop
    if app.partner_statement_wait(s.id) is not null then raise exception 'Not paid. %. It is paid once that is settled, or an Admin voids the statement.', app.partner_statement_wait(s.id) using errcode = 'P0001'; end if;
    with recursive ch (id) as (select s.id union select l.from_id from ch join app.partner_statement_line l on l.statement_id = ch.id and l.live and l.kind = 'carried') select array_agg(id) into v_ids from ch;
    with x as (update app.partner_earning set paid_at = now(), paid_ref = v_ref where paid_at is null and id in (select earning_id from app.partner_statement_line where statement_id = any (v_ids) and live and kind = 'earning') returning cents) select coalesce(sum(cents), 0) into v_sum from x;
    with x as (update app.partner_correction set paid_at = now(), paid_ref = v_ref where paid_at is null and id in (select correction_id from app.partner_statement_line where statement_id = any (v_ids) and live and kind = 'correction') returning cents) select coalesce(sum(cents), 0) into v_part from x;
    if v_sum + v_part <> s.pay_cents then raise exception 'The lines of this statement do not add up to what it pays. Nothing is recorded: tell an Admin.' using errcode = 'P0001'; end if;
    update app.partner_statement set paid_at = now(), paid_ref = v_ref, paid_by = app.staff_now() where id = s.id returning * into s;
    perform app.payout_run_paid('partner', s.id, v_ref);
    perform app.partner_statement_said(s, 'paid', jsonb_build_object('reference', v_ref));
    n := n + 1;
  end loop;
  if n = 0 then raise exception 'Nothing is owed to this partner on an approved statement.' using errcode = 'P0001'; end if;
  return jsonb_build_object('ok', true, 'rows', n);
end $$;

-- ---------------------------------------------------------------- 2. staff commission: what a locked month owes each person, and when it was paid
create table app.commission_due (
  month            date not null references app.commission_month (month) on delete restrict,
  staff_id         uuid not null references app.staff (id) on delete restrict,
  devices          integer not null,
  per_device_cents integer not null,
  cents            integer not null,          -- as on the statement the person got; below zero: taken back from the next months
  paid_at          timestamptz,
  paid_ref         text,
  paid_by          uuid references app.staff (id) on delete restrict,
  primary key (month, staff_id)
);
create index commission_due_staff on app.commission_due (staff_id) where paid_at is null;
create index commission_due_paid_by on app.commission_due (paid_by);
insert into app.commission_due (month, staff_id, devices, per_device_cents, cents) select m.month, r.staff_id, r.devices, r.per_device, r.cents from app.commission_month m cross join lateral app.commission_rows(m.month) r where r.cents <> 0;
create function app.commission_due_guard() returns trigger language plpgsql set search_path = app, pg_temp as $$
begin
  if tg_op = 'DELETE' or old.paid_at is not null or to_jsonb(new) - '{paid_at,paid_ref,paid_by}'::text[] is distinct from to_jsonb(old) - '{paid_at,paid_ref,paid_by}'::text[] then raise exception 'The commission of a locked month does not change.' using errcode = 'P0001'; end if;
  return new;
end $$;
create trigger commission_due_guard before update or delete on app.commission_due for each row execute function app.commission_due_guard();
select pg_temp.patch_fn('app.commission_lock(jsonb)'::regprocedure, $o$  for r in select x.*, s.email$o$, $n$  insert into app.commission_due (month, staff_id, devices, per_device_cents, cents) select v_month, x.staff_id, x.devices, x.per_device, x.cents from app.commission_rows(v_month) x where x.cents <> 0;
  for r in select x.*, s.email$n$);
select pg_temp.patch_fn('app.commissions_view(jsonb)'::regprocedure, $o$    'tiers',$o$, $n$    'paid', (select coalesce(jsonb_object_agg(d.staff_id, jsonb_build_object('cents', d.cents, 'paid_at', d.paid_at)), '{}'::jsonb) from app.commission_due d where d.month = (select mm from m) and (app.staff_role_now() = 'admin' or d.staff_id = app.staff_now())),
    'tiers',$n$);
-- Every locked month a person is owed, in one payment. Called by the run only.
create function app.commission_pay(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v_staff uuid := (p ->> 'staff_id')::uuid; v_ref text := left(nullif(btrim(coalesce(p ->> 'reference', '')), ''), 80); v_cents bigint;
begin
  if v_ref is null then raise exception 'The payment reference is required.' using errcode = 'P0001'; end if;
  perform 1 from app.commission_due where staff_id = v_staff and paid_at is null order by month for update;
  select sum(cents) into v_cents from app.commission_due where staff_id = v_staff and paid_at is null;
  if coalesce(v_cents, 0) <= 0 then raise exception 'No commission is owed to this person.' using errcode = 'P0001'; end if;
  update app.commission_due set paid_at = now(), paid_ref = v_ref, paid_by = app.staff_now() where staff_id = v_staff and paid_at is null;
  insert into app.audit_log (actor, action, subject, detail) values (coalesce(app.staff_now()::text, 'system'), 'commission_paid', v_staff::text, jsonb_build_object('cents', v_cents, 'reference', v_ref));
  perform app.payout_run_paid('staff', v_staff, v_ref);
  return jsonb_build_object('ok', true, 'cents', v_cents);
end $$;

-- ---------------------------------------------------------------- 3. the run
create table app.payout_run (
  id          uuid primary key default gen_random_uuid(),
  week        date not null,                                   -- its Monday
  status      text not null default 'open' check (status in ('open', 'prepared', 'approved', 'done')),
  made_at     timestamptz not null default now(),
  made_by     uuid references app.staff (id) on delete restrict,
  prepared_by uuid references app.staff (id) on delete restrict,
  prepared_at timestamptz,
  approved_by uuid references app.staff (id) on delete restrict,
  approved_at timestamptz,
  done_at     timestamptz,
  closed_by   uuid references app.staff (id) on delete restrict,
  close_reason text check (length(close_reason) between 5 and 300),
  check (approved_by is null or approved_by <> prepared_by)
);
create unique index payout_run_one on app.payout_run ((true)) where status <> 'done';   -- one run at a time
create index payout_run_made on app.payout_run (made_at desc);
create index payout_run_made_by on app.payout_run (made_by);
create index payout_run_prepared_by on app.payout_run (prepared_by);
create index payout_run_approved_by on app.payout_run (approved_by);
create index payout_run_closed_by on app.payout_run (closed_by);
create table app.payout_run_row (
  id           uuid primary key default gen_random_uuid(),
  run_id       uuid not null references app.payout_run (id) on delete restrict,
  kind         text not null check (kind in ('seller', 'partner', 'staff')),
  payout_id    uuid references app.payout (id) on delete restrict,
  statement_id uuid references app.partner_statement (id) on delete restrict,
  staff_id     uuid references app.staff (id) on delete restrict,
  cents        integer not null check (cents > 0),
  who          text not null,
  method       text,
  pay_to       text,
  mark         text not null,                                   -- a fingerprint of the amount, the name and where it goes
  reasons      text[] not null default '{}',
  state        text not null default 'in' check (state in ('in', 'out', 'dropped', 'paid')),
  why          text,
  by_id        uuid references app.staff (id) on delete restrict,
  reference    text,
  paid_at      timestamptz,
  created_at   timestamptz not null default now(),
  check ((kind = 'seller') = (payout_id is not null) and (kind = 'partner') = (statement_id is not null) and (kind = 'staff') = (staff_id is not null)),
  check (state not in ('out', 'dropped') or why is not null)
);
create index payout_run_row_run on app.payout_run_row (run_id, state);
create unique index payout_run_row_payout on app.payout_run_row (payout_id, run_id);
create unique index payout_run_row_statement on app.payout_run_row (statement_id, run_id);
create unique index payout_run_row_staff on app.payout_run_row (staff_id, run_id);
create index payout_run_row_by on app.payout_run_row (by_id);

create function app.payout_run_mark(p_kind text, p_id uuid) returns text language sql stable security definer set search_path = app, pg_temp as $$
  select md5(case p_kind
    when 'seller' then (select jsonb_build_array(y.amount_cents, x.name, x.email, x.payout_method, x.payout_detail, case when x.payout_method = 'bank' then (select b.id from app.payout_bank b where b.party_id = x.id and b.is_current) end)::text from app.payout y left join app.seller x on x.id = y.seller_id where y.id = p_id)
    when 'partner' then (select jsonb_build_array(s.pay_cents, s.status, pt.name, pt.contact_email)::text from app.partner_statement s join app.partner pt on pt.id = s.partner_id where s.id = p_id)
    when 'staff' then (select jsonb_build_array((select sum(cents) from app.commission_due where staff_id = p_id and paid_at is null), s.name, s.email)::text from app.staff s where s.id = p_id) end) $$;

-- Everything that is due now, with its reasons and what stands in the way. A payout Airwallex has is not here.
create function app.payout_run_due() returns table (kind text, ref uuid, cents integer, who text, method text, pay_to text, mark text, reasons text[], blockers text[]) language sql stable security definer set search_path = app, pg_temp as $$
  select 'seller', y.id, y.amount_cents, coalesce(x.name, x.email, s.contact ->> 'name', s.code), x.payout_method, x.payout_detail, app.payout_run_mark('seller', y.id),
      array_remove(array[s.code || ': ' || s.title, case when y.kind = 'correction' then 'Correction: ' || coalesce(y.note, 'no note') end, case when app.payout_late(y) then 'Late: due ' || to_char(y.due_at at time zone 'America/Toronto', 'FMMon FMDD') end,
        case when y.status = 'failed' then 'It came back before: ' || coalesce(y.fail_reason, 'no reason given') end, case when y.needs_approval then 'Above the Finance limit' end], null),
      case when y.kind = 'payout' then coalesce(app.payout_blockers(y.sale_id), '{}') else '{}' end || case when x.id is null then array['This sale has no seller account'] else '{}'::text[] end
    from app.payout y join app.sale s on s.id = y.sale_id left join app.seller x on x.id = y.seller_id
   where y.status in ('due', 'ready', 'approved', 'failed') and y.awx_queued_at is null and y.amount_cents > 0
  union all
  select 'partner', s.id, s.pay_cents, pt.name, 'etransfer', pt.contact_email, app.payout_run_mark('partner', s.id),
      array_remove(array['Statement of ' || to_char(s.month, 'FMMonth YYYY'), case when s.correction_cents <> 0 then 'With a correction of ' || case when s.correction_cents < 0 then '-' else '' end || app.money_exact(abs(s.correction_cents)) end, case when s.carried_cents <> 0 then 'With an amount carried from before' end], null),
      case when pt.contact_email is null then array['This partner has no email address to pay to'] else '{}'::text[] end || array_remove(array[app.partner_statement_wait(s.id)], null)
    from app.partner_statement s join app.partner pt on pt.id = s.partner_id where s.status = 'approved' and s.paid_at is null and s.pay_cents > 0
  union all
  select 'staff', s.id, d.cents::integer, s.name, 'etransfer', s.email, app.payout_run_mark('staff', s.id), d.reasons, '{}'::text[]
    from (select staff_id, sum(cents) cents, array_agg('Commission of ' || to_char(month, 'FMMonth YYYY') || case when cents < 0 then ', taken back ' else ', ' || devices || ' devices, ' end || app.money_exact(abs(cents)) order by month) reasons from app.commission_due where paid_at is null group by staff_id) d
    join app.staff s on s.id = d.staff_id where d.cents > 0 $$;

create function app.payout_run_get_row(p_id uuid, p_status text[], p_else text) returns app.payout_run language plpgsql security definer set search_path = app, pg_temp as $$
declare u app.payout_run;
begin
  select * into u from app.payout_run where id = p_id for update;
  if u.id is null then raise exception 'That run was not found.' using errcode = 'P0001'; end if;
  if not (u.status = any (p_status)) then raise exception '%', p_else using errcode = 'P0001'; end if;
  return u;
end $$;
create function app.payout_run_said(u app.payout_run, p_what text, p_detail jsonb default '{}') returns void language plpgsql security definer set search_path = app, pg_temp as $$
begin
  insert into app.audit_log (actor, action, subject, detail) values (coalesce(app.staff_now()::text, 'tick'), 'payout_run_' || p_what, u.id::text, p_detail);
  perform app.live_bump(array['payouts']);
end $$;
create function app.payout_run_tell(u app.payout_run, p_what text, p_roles text[], p_title text, p_more jsonb default '{}') returns void language sql security definer set search_path = app, pg_temp as $$
  select app.notify_staff('staff_payout_run', p_roles, jsonb_build_object('collected', p_what = 'collected', 'to_approve', p_what = 'to_approve', 'to_pay', p_what = 'to_pay', 'dropped', p_what = 'dropped', 'run_id', u.id::text,
      'count', (select count(*)::text from app.payout_run_row where run_id = u.id and state = 'in'), 'amount', app.money_exact((select coalesce(sum(cents), 0)::integer from app.payout_run_row where run_id = u.id and state = 'in'))) || p_more,
    p_title, '/staff/payout-run?run=' || u.id, case when p_what = 'collected' then 'normal' else 'urgent' end, 'payout-run:' || p_what || ':' || u.id || ':' || extract(epoch from clock_timestamp())::bigint) $$;

-- An open run takes what is due now. A row that was left out stays out.
create function app.payout_run_fill(p_run uuid) returns void language plpgsql security definer set search_path = app, pg_temp as $$
begin
  delete from app.payout_run_row r where r.run_id = p_run and not exists (select 1 from app.payout_run_due() d where d.kind = r.kind and d.ref = coalesce(r.payout_id, r.statement_id, r.staff_id));
  update app.payout_run_row r set cents = d.cents, who = d.who, method = d.method, pay_to = d.pay_to, mark = d.mark, reasons = d.reasons from app.payout_run_due() d where r.run_id = p_run and d.kind = r.kind and d.ref = coalesce(r.payout_id, r.statement_id, r.staff_id);
  insert into app.payout_run_row (run_id, kind, payout_id, statement_id, staff_id, cents, who, method, pay_to, mark, reasons)
    select p_run, d.kind, case d.kind when 'seller' then d.ref end, case d.kind when 'partner' then d.ref end, case d.kind when 'staff' then d.ref end, d.cents, d.who, d.method, d.pay_to, d.mark, d.reasons from app.payout_run_due() d on conflict do nothing;
end $$;
create function app.payout_run_start(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare u app.payout_run; v_week date := date_trunc('week', app.today_toronto())::date; v_new boolean;
begin
  if not exists (select 1 from app.payout_run where status <> 'done') and not exists (select 1 from app.payout_run_due()) then raise exception 'Nothing is due right now.' using errcode = 'P0001'; end if;
  insert into app.payout_run (week, made_by) values (v_week, app.staff_now()) on conflict do nothing returning * into u;
  v_new := u.id is not null;
  if not v_new then
    select * into u from app.payout_run where status <> 'done' for update;
    if u.id is null or u.status <> 'open' then raise exception 'A run is waiting already. Finish it first.' using errcode = 'P0001'; end if;
  end if;
  perform app.payout_run_fill(u.id);
  perform app.payout_run_said(u, case when v_new then 'start' else 'collect' end);
  return jsonb_build_object('ok', true, 'id', u.id, 'new', v_new);
end $$;
-- Once a week, from the day in Settings. With nothing due, or a run still waiting, none is made.
create function app.payout_run_tick() returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare u app.payout_run; j jsonb;
begin
  if not app.setting_bool('payout_run_on', true) or extract(isodow from app.today_toronto()) < least(greatest(app.setting_num('payout_run_day', 1), 1), 7)
     or exists (select 1 from app.payout_run where status <> 'done' or week = date_trunc('week', app.today_toronto())::date) or not exists (select 1 from app.payout_run_due()) then return jsonb_build_object('made', 0); end if;
  j := app.payout_run_start('{}'::jsonb);
  select * into u from app.payout_run where id = (j ->> 'id')::uuid;
  perform app.payout_run_tell(u, 'collected', array['finance'], 'The payout run of this week is ready to check');
  return jsonb_build_object('made', 1);
end $$;

-- A run with nothing left to pay is done.
create function app.payout_run_settle(p_run uuid) returns void language sql security definer set search_path = app, pg_temp as $$
  update app.payout_run set status = 'done', done_at = now() where id = p_run and status = 'approved' and not exists (select 1 from app.payout_run_row where run_id = p_run and state = 'in') $$;
-- The function that paid says so: the row of the last approved run is ticked off.
create function app.payout_run_paid(p_kind text, p_ref uuid, p_reference text) returns void language plpgsql security definer set search_path = app, pg_temp as $$
declare r app.payout_run_row;
begin
  select x.* into r from app.payout_run_row x join app.payout_run u on u.id = x.run_id where x.kind = p_kind and coalesce(x.payout_id, x.statement_id, x.staff_id) = p_ref and u.status in ('approved', 'done') order by u.made_at desc limit 1;
  if r.id is null then return; end if;
  perform 1 from app.payout_run where id = r.run_id for update;
  update app.payout_run_row set state = 'paid', why = null, reference = p_reference, paid_at = now(), by_id = app.staff_now() where id = r.id and state in ('in', 'dropped');
  perform app.payout_run_settle(r.run_id);
  perform app.live_bump(array['payouts']);
end $$;
create function app.payout_run_drop(p_row uuid, p_why text) returns void language plpgsql security definer set search_path = app, pg_temp as $$
declare r app.payout_run_row; u app.payout_run;
begin
  select x.* into u from app.payout_run x join app.payout_run_row y on y.run_id = x.id where y.id = p_row for update of x;
  update app.payout_run_row set state = 'dropped', why = p_why, by_id = null where id = p_row and state in ('in', 'paid') returning * into r;
  if r.id is null then return; end if;
  -- Airwallex never took it yet: it comes off, as with a new bank account (0077). One it took stays for an Admin to check there (0179)
  update app.payout set awx_queued_at = null, awx_queued_by = null, bank_id = null where id = r.payout_id and awx_queued_at is not null and request_id is null and transfer_id is null;
  perform app.payout_run_tell(u, 'dropped', array['finance'], 'A payment dropped out of the payout run: ' || r.who, jsonb_build_object('who', r.who, 'row_amount', app.money_exact(r.cents), 'drop_why', p_why));
  perform app.payout_run_settle(u.id);
  perform app.payout_run_said(u, 'dropped', jsonb_build_object('row', r.id, 'why', p_why));
end $$;
-- After the approval the amount, the name and where it goes must stay as they were.
create function app.payout_run_recheck(p_seller uuid, p_partner uuid, p_staff uuid) returns void language plpgsql security definer set search_path = app, pg_temp as $$
declare r app.payout_run_row;
begin
  for r in select x.* from app.payout_run_row x join app.payout_run u on u.id = x.run_id and u.status = 'approved' left join app.payout y on y.id = x.payout_id left join app.partner_statement s on s.id = x.statement_id
            where x.state = 'in' and (y.seller_id = p_seller or s.partner_id = p_partner or x.staff_id = p_staff) order by x.id loop
    if app.payout_run_mark(r.kind, coalesce(r.payout_id, r.statement_id, r.staff_id)) is distinct from r.mark then perform app.payout_run_drop(r.id, 'The name or where the money goes changed after the approval'); end if;
  end loop;
end $$;
create function app.payout_run_watch() returns trigger language plpgsql security definer set search_path = app, pg_temp as $$
declare r app.payout_run_row; v_run text;
begin
  if tg_table_name = 'seller' then perform app.payout_run_recheck(new.id, null, null);
  elsif tg_table_name = 'payout_bank' then perform app.payout_run_recheck(new.party_id, null, null);
  elsif tg_table_name = 'partner' then perform app.payout_run_recheck(null, new.id, null);
  elsif tg_table_name = 'partner_statement' then perform app.payout_run_recheck(null, new.partner_id, null);
  elsif tg_table_name = 'staff' then perform app.payout_run_recheck(null, null, new.id);
  elsif tg_table_name = 'commission_due' then perform app.payout_run_recheck(null, null, new.staff_id);
  else
    if new.status = 'sent' and old.status <> 'sent' then perform app.payout_run_paid('seller', new.id, new.reference); return new; end if;
    select x.* into r from app.payout_run_row x join app.payout_run u on u.id = x.run_id where x.payout_id = new.id and u.status in ('approved', 'done') order by u.made_at desc limit 1;
    if r.id is null then return new; end if;
    if old.status = 'sent' and new.status = 'failed' and r.state = 'paid' then perform app.payout_run_drop(r.id, 'It came back: ' || coalesce(new.fail_reason, 'no reason given'));
    elsif r.state = 'in' and new.status not in ('ready', 'approved') then perform app.payout_run_drop(r.id, case when new.status = 'failed' then 'It failed: ' || coalesce(new.fail_reason, 'no reason given') else 'The payout changed after the approval and starts over' end);
    elsif r.state = 'in' and app.payout_run_mark('seller', new.id) is distinct from r.mark then perform app.payout_run_drop(r.id, 'The amount or the person changed after the approval'); end if;
  end if;
  return new;
end $$;
create trigger payout_run_watch after update of status, amount_cents, seller_id on app.payout for each row when ((old.status, old.amount_cents, old.seller_id) is distinct from (new.status, new.amount_cents, new.seller_id)) execute function app.payout_run_watch();
create trigger payout_run_watch after update of name, email, payout_method, payout_detail on app.seller for each row when ((old.name, old.email, old.payout_method, old.payout_detail) is distinct from (new.name, new.email, new.payout_method, new.payout_detail)) execute function app.payout_run_watch();
create trigger payout_run_watch after insert or update of is_current on app.payout_bank for each row when (new.is_current) execute function app.payout_run_watch();
create trigger payout_run_watch after update of name, contact_email on app.partner for each row when ((old.name, old.contact_email) is distinct from (new.name, new.contact_email)) execute function app.payout_run_watch();
create trigger payout_run_watch after update of status on app.partner_statement for each row when (old.status = 'approved' and new.status = 'void') execute function app.payout_run_watch();
create trigger payout_run_watch after update of name, email on app.staff for each row when ((old.name, old.email) is distinct from (new.name, new.email)) execute function app.payout_run_watch();

create trigger payout_run_watch after insert on app.commission_due for each row execute function app.payout_run_watch();

create function app.payout_run_out(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare r app.payout_run_row; u app.payout_run; v_why text := regexp_replace(btrim(coalesce(p ->> 'reason', '')), '\s+', ' ', 'g');
begin
  select * into r from app.payout_run_row where id = (p ->> 'id')::uuid;
  if r.id is null then raise exception 'That row was not found.' using errcode = 'P0001'; end if;
  perform 1 from app.payout where id = r.payout_id for update;
  u := app.payout_run_get_row(r.run_id, array['open', 'prepared', 'approved'], 'This run is done.');
  select * into r from app.payout_run_row where id = r.id for update;
  if r.state <> 'in' then raise exception 'This row is not in the run any more.' using errcode = 'P0001'; end if;
  if length(v_why) not between 5 and 200 then raise exception 'Say why it is left out, in 5 to 200 letters.' using errcode = 'P0001'; end if;
  if exists (select 1 from app.payout where id = r.payout_id and awx_queued_at is not null) then raise exception 'This payout is with Airwallex. An Admin takes it off Airwallex on Payouts first.' using errcode = 'P0001'; end if;
  update app.payout_run_row set state = 'out', why = v_why, by_id = app.staff_now() where id = r.id;
  perform app.payout_run_settle(u.id);
  perform app.payout_run_said(u, 'out', jsonb_build_object('row', r.id, 'why', v_why));
  return jsonb_build_object('ok', true);
end $$;
create function app.payout_run_back(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare r app.payout_run_row; u app.payout_run;
begin
  select * into r from app.payout_run_row where id = (p ->> 'id')::uuid;
  if r.id is null then raise exception 'That row was not found.' using errcode = 'P0001'; end if;
  u := app.payout_run_get_row(r.run_id, array['open'], 'A row is put back only while the run is open. It comes again with the next run.');
  update app.payout_run_row set state = 'in', why = null, by_id = null where id = r.id and state = 'out';
  if not found then raise exception 'This row is in the run already.' using errcode = 'P0001'; end if;
  perform app.payout_run_said(u, 'back', jsonb_build_object('row', r.id));
  return jsonb_build_object('ok', true);
end $$;

-- The payouts of a run are locked before the run itself, in one order, as every payment does.
create function app.payout_run_lock(p_run uuid) returns void language sql security definer set search_path = app, pg_temp as $$
  select 1 from app.payout where id in (select payout_id from app.payout_run_row where run_id = p_run) order by id for update;
  select 1 from app.partner_statement where id in (select statement_id from app.payout_run_row where run_id = p_run) order by id for update;
  select 1 from app.commission_due where paid_at is null and staff_id in (select staff_id from app.payout_run_row where run_id = p_run) order by month, staff_id for update $$;

-- Finance read every row. A row with something in its way waits for the next run. Each payout is prepared the usual way.
create function app.payout_run_prepare(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare u app.payout_run; r record; v_why text; n integer; v_sum bigint;
begin
  perform app.payout_run_lock((p ->> 'id')::uuid);
  u := app.payout_run_get_row((p ->> 'id')::uuid, array['open'], 'This run is not open any more.');
  for r in select x.*, d.blockers, d.ref, d.mark as now_mark from app.payout_run_row x left join app.payout_run_due() d on d.kind = x.kind and d.ref = coalesce(x.payout_id, x.statement_id, x.staff_id) where x.run_id = u.id and x.state = 'in' order by x.id loop
    v_why := case when r.ref is null then 'It is not due any more' when cardinality(r.blockers) > 0 then array_to_string(r.blockers, '. ') when r.now_mark <> r.mark then 'changed' end;
    if v_why = 'changed' then raise exception 'The payment to % changed since the run was collected. Press Collect again, then look at it.', r.who using errcode = 'P0001'; end if;
    if v_why is null and r.kind = 'seller' and (select status from app.payout where id = r.payout_id) in ('due', 'failed') then
      begin perform app.payout_prepare(jsonb_build_object('id', r.payout_id)); exception when sqlstate 'P0001' then v_why := sqlerrm; end;
    end if;
    if v_why is not null then update app.payout_run_row set state = 'out', why = left(v_why, 400), by_id = null where id = r.id; end if;
  end loop;
  select count(*), coalesce(sum(cents), 0) into n, v_sum from app.payout_run_row where run_id = u.id and state = 'in';
  if n = 0 then raise exception 'No row can be paid yet. Clear what is in the way first.' using errcode = 'P0001'; end if;
  update app.payout_run set status = 'prepared', prepared_by = app.staff_now(), prepared_at = now() where id = u.id returning * into u;
  perform app.payout_run_said(u, 'prepare', jsonb_build_object('rows', n, 'cents', v_sum));
  perform app.payout_run_tell(u, 'to_approve', array[]::text[], 'The payout run waits for your approval: ' || app.money_exact(v_sum::integer));
  return jsonb_build_object('ok', true, 'rows', n);
end $$;
create function app.payout_run_reopen(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare u app.payout_run := app.payout_run_get_row((p ->> 'id')::uuid, array['prepared'], 'Only a run that waits for approval goes back.');
begin
  update app.payout_run set status = 'open', prepared_by = null, prepared_at = null where id = u.id returning * into u;
  update app.payout_run_row set state = 'in', why = null where run_id = u.id and state = 'out' and by_id is null;
  perform app.payout_run_fill(u.id);
  perform app.payout_run_said(u, 'reopen', jsonb_build_object('reason', left(btrim(coalesce(p ->> 'reason', '')), 300)));
  return jsonb_build_object('ok', true);
end $$;

-- One approval, by an Admin who did not prepare it. A row that changed, or that this Admin prepared or earns, drops out.
-- With Airwallex on, a seller with a verified bank account goes on Airwallex here, the usual way. Nothing else is sent.
create function app.payout_run_approve(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare u app.payout_run; r record; y app.payout; v_why text; n integer; v_sum bigint; v_drop integer; v_awx integer := 0; v_me uuid := app.staff_now();
begin
  if app.role_now() is distinct from 'admin' then raise exception 'The payout run is approved by an Admin.' using errcode = '42501'; end if;
  perform app.payout_run_lock((p ->> 'id')::uuid);
  u := app.payout_run_get_row((p ->> 'id')::uuid, array['prepared'], 'This run is not waiting for approval.');
  if v_me is null or u.prepared_by = v_me then raise exception 'You prepared this run, so another Admin approves it.' using errcode = '42501'; end if;
  if p ? 'cents' and (p ->> 'cents')::bigint is distinct from (select sum(cents) from app.payout_run_row where run_id = u.id and state = 'in') then raise exception 'The run changed while you had it open. Look at it again.' using errcode = 'P0001'; end if;
  for r in select x.*, d.blockers, d.ref, d.mark as now_mark from app.payout_run_row x left join app.payout_run_due() d on d.kind = x.kind and d.ref = coalesce(x.payout_id, x.statement_id, x.staff_id) where x.run_id = u.id and x.state = 'in' order by x.id loop
    v_why := case when r.ref is null then 'It is not due any more' when r.now_mark <> r.mark then 'The amount, the name or where the money goes changed after it was prepared' when cardinality(r.blockers) > 0 then array_to_string(r.blockers, '. ') when r.staff_id = v_me then 'It pays the person who approves' end;
    if v_why is null and r.kind = 'seller' then
      select * into y from app.payout where id = r.payout_id;
      if y.status not in ('ready', 'approved') then v_why := 'The payout started over after it was prepared';
      elsif y.prepared_by = v_me then v_why := 'The person who approves the run prepared this payout';
      elsif y.status = 'ready' and y.needs_approval then
        begin perform app.payout_approve(jsonb_build_object('id', y.id)); exception when sqlstate 'P0001' or insufficient_privilege then v_why := sqlerrm; end;
      end if;
    end if;
    if v_why is not null then update app.payout_run_row set state = 'dropped', why = left(v_why, 400), by_id = null where id = r.id; end if;
  end loop;
  update app.payout_run set status = 'approved', approved_by = v_me, approved_at = now() where id = u.id returning * into u;
  if (select on_ from app.payout_switch) then
    for r in select x.payout_id from app.payout_run_row x join app.payout o on o.id = x.payout_id where x.run_id = u.id and x.state = 'in' and o.method = 'bank' and app.payout_bank_of(o.seller_id) is not null order by x.id loop
      begin perform app.payout_awx_queue(jsonb_build_object('id', r.payout_id)); v_awx := v_awx + 1; exception when sqlstate 'P0001' then null; end;   -- it stays on the list to pay by hand
    end loop;
  end if;
  select count(*) filter (where state = 'in'), coalesce(sum(cents) filter (where state = 'in'), 0), count(*) filter (where state = 'dropped') into n, v_sum, v_drop from app.payout_run_row where run_id = u.id;
  perform app.payout_run_said(u, 'approve', jsonb_build_object('rows', n, 'cents', v_sum, 'dropped', v_drop, 'airwallex', v_awx));
  if n > 0 then perform app.payout_run_tell(u, 'to_pay', array['finance'], 'The payout run is approved: ' || app.money_exact(v_sum::integer) || ' to pay'); end if;
  perform app.payout_run_settle(u.id);
  return jsonb_build_object('ok', true, 'rows', n, 'dropped', v_drop, 'airwallex', v_awx, 'said', n || ' approved' || case when v_drop > 0 then ', ' || v_drop || ' dropped out' else '' end || case when v_awx > 0 then ', ' || v_awx || ' on Airwallex' else '' end || '.');
end $$;

-- Finance paid a row from the bank and ticks it off. The payment is recorded by the function that always recorded it.
create function app.payout_run_pay(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare r app.payout_run_row; v_ref text := btrim(coalesce(p ->> 'reference', ''));
begin
  select * into r from app.payout_run_row where id = (p ->> 'id')::uuid;
  if r.id is null then raise exception 'That row was not found.' using errcode = 'P0001'; end if;
  if length(v_ref) < 4 then raise exception 'The payment reference is required (the e-Transfer confirmation number, the receipt number or the cheque number).' using errcode = 'P0001'; end if;
  if r.kind = 'staff' and r.staff_id = app.staff_now() then raise exception 'This is your own commission, so a colleague records it as paid.' using errcode = '42501'; end if;
  -- what is paid is locked first: the same payment from another window waits here, then finds it paid
  perform 1 from app.payout where id = r.payout_id for update;
  perform 1 from app.partner_statement where id = r.statement_id for update;
  perform 1 from app.commission_due where staff_id = r.staff_id and paid_at is null order by month for update;
  perform app.payout_run_get_row(r.run_id, array['approved', 'done'], 'This run is not approved yet.');
  select * into r from app.payout_run_row where id = r.id for update;
  if r.state = 'paid' then raise exception 'This was paid already, reference %.', coalesce(r.reference, 'not given') using errcode = 'P0001'; end if;
  if r.state <> 'in' then raise exception 'This row is not in the run any more: %', coalesce(r.why, 'left out') using errcode = 'P0001'; end if;
  if app.payout_run_mark(r.kind, coalesce(r.payout_id, r.statement_id, r.staff_id)) is distinct from r.mark then raise exception 'The amount, the name or where the money goes changed after the approval. Do not pay it: it comes again with the next run.' using errcode = 'P0001'; end if;
  case r.kind
    when 'seller' then perform app.payout_send(jsonb_build_object('id', r.payout_id, 'reference', v_ref));
    when 'partner' then perform app.partner_pay(jsonb_build_object('id', (select partner_id from app.partner_statement where id = r.statement_id), 'statement', r.statement_id, 'reference', v_ref));
    else perform app.commission_pay(jsonb_build_object('staff_id', r.staff_id, 'reference', v_ref)); end case;
  if (select state from app.payout_run_row where id = r.id) <> 'paid' then raise exception 'The payment was not recorded. Try again.' using errcode = 'P0001'; end if;
  return jsonb_build_object('ok', true);
end $$;
create function app.payout_run_close(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare u app.payout_run; v_why text := btrim(coalesce(p ->> 'reason', ''));
begin
  perform app.payout_run_lock((p ->> 'id')::uuid);
  u := app.payout_run_get_row((p ->> 'id')::uuid, array['open', 'prepared', 'approved'], 'This run is done.');
  if length(v_why) not between 5 and 300 then raise exception 'Say why the run ends here.' using errcode = 'P0001'; end if;
  if exists (select 1 from app.payout_run_row r join app.payout y on y.id = r.payout_id where r.run_id = u.id and r.state = 'in' and y.awx_queued_at is not null) then raise exception 'Airwallex still has a payout of this run. Wait for it, or an Admin takes it off Airwallex on Payouts.' using errcode = 'P0001'; end if;
  update app.payout_run_row set state = 'out', why = 'The run was ended: ' || v_why, by_id = app.staff_now() where run_id = u.id and state = 'in';
  update app.payout_run set status = 'done', done_at = now(), closed_by = app.staff_now(), close_reason = v_why where id = u.id returning * into u;
  perform app.payout_run_said(u, 'close', jsonb_build_object('reason', v_why));
  return jsonb_build_object('ok', true);
end $$;

-- The review page: the run that waits, or the one asked for, and the runs before it.
create function app.payout_run_view(p jsonb) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  with due as materialized (select * from app.payout_run_due()),
  u as (select * from app.payout_run where id = coalesce(case when p ->> 'run' ~ '^[0-9a-f-]{36}$' then (p ->> 'run')::uuid end, (select id from app.payout_run where status <> 'done'))),
  r as (select x.*, d.ref, d.blockers, d.mark as now_mark, y.sale_id, y.status as payout_status, y.prepared_by as payout_by, y.awx_queued_at, y.awx_status, y.awx_error, coalesce(y.due_at, x.created_at) as due_at
    from app.payout_run_row x join u on u.id = x.run_id left join due d on d.kind = x.kind and d.ref = coalesce(x.payout_id, x.statement_id, x.staff_id) left join app.payout y on y.id = x.payout_id)
  select jsonb_build_object('me', app.staff_now(), 'role', app.role_now(), 'awx_on', (select on_ from app.payout_switch), 'day', app.setting_num('payout_run_day', 1), 'on', app.setting_bool('payout_run_on', true), 'promise_hours', app.setting_num('payout_promise_hours', 24),
    'due', (select jsonb_build_object('count', count(*), 'cents', coalesce(sum(cents), 0)) from due),
    'live', (select id from app.payout_run where status <> 'done'),
    'run', (select jsonb_build_object('id', u.id, 'week', u.week, 'status', u.status, 'made_at', u.made_at, 'made_by', (select name from app.staff where id = u.made_by), 'prepared_id', u.prepared_by, 'prepared_by', (select name from app.staff where id = u.prepared_by), 'prepared_at', u.prepared_at,
        'approved_by', (select name from app.staff where id = u.approved_by), 'approved_at', u.approved_at, 'done_at', u.done_at, 'closed_by', (select name from app.staff where id = u.closed_by), 'close_reason', u.close_reason,
        'in_count', (select count(*) from r where state = 'in'), 'in_cents', (select coalesce(sum(cents), 0) from r where state = 'in'), 'paid_count', (select count(*) from r where state = 'paid'), 'paid_cents', (select coalesce(sum(cents), 0) from r where state = 'paid'),
        'more', case when u.status = 'open' then (select count(*) from due d where not exists (select 1 from r where r.kind = d.kind and r.ref = d.ref)) else 0 end,
        'kinds', (select coalesce(jsonb_object_agg(k.kind, jsonb_build_object('count', k.n, 'cents', k.c)), '{}'::jsonb) from (select kind, count(*) n, sum(cents) c from r where state in ('in', 'paid') group by kind) k),
        'rows', (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'kind', r.kind, 'cents', r.cents, 'who', r.who, 'method', r.method, 'pay_to', r.pay_to, 'reasons', r.reasons, 'state', r.state, 'why', r.why, 'by', (select name from app.staff where id = r.by_id), 'reference', r.reference, 'paid_at', r.paid_at,
            'url', case r.kind when 'seller' then '/staff/sales/' || r.sale_id when 'partner' then '/staff/partner-statements/' || r.statement_id else '/staff/commissions' end,
            'blockers', case when r.state <> 'in' or r.awx_queued_at is not null then '[]'::jsonb when r.ref is null then '["It is not due any more"]'::jsonb when r.now_mark <> r.mark then '["It changed since it was collected"]'::jsonb else to_jsonb(r.blockers) end,
            'mine', r.payout_by = app.staff_now() or r.staff_id = app.staff_now(),
            'awx', case when r.awx_queued_at is not null then 'Airwallex has it: it is ticked off when it is paid' when r.awx_error is not null and r.state = 'in' then r.awx_error end)
          order by array_position(array['in', 'dropped', 'out', 'paid'], r.state), r.due_at desc, r.id), '[]'::jsonb) from r)) from u),
    'past', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'week', x.week, 'made_at', x.made_at, 'done_at', x.done_at, 'approved_by', (select name from app.staff where id = x.approved_by), 'paid_count', (select count(*) from app.payout_run_row where run_id = x.id and state = 'paid'), 'paid_cents', (select coalesce(sum(cents), 0) from app.payout_run_row where run_id = x.id and state = 'paid'),
        'left_out', (select count(*) from app.payout_run_row where run_id = x.id and state in ('out', 'dropped'))) order by x.made_at desc), '[]'::jsonb) from (select * from app.payout_run where status = 'done' order by made_at desc limit 26) x)) $$;

-- ---------------------------------------------------------------- 4. the books
update app.ledger_account set note = 'Commissions of locked months, paid with the payout run' where code = '2210';
select pg_temp.patch_fn('app.ledger_sweep(jsonb)'::regprocedure, $o$    union all select 'expense:' || e.id, 11,$o$, $n$    -- 0184: a partner correction an Admin approved and when it was paid, and staff commission paid
    union all select 'partner_fix:' || c.id, 17, c.id::text from app.partner_correction c where c.approved_at is not null and not exists (select 1 from app.journal j where j.source_key = 'partner_fix:' || c.id)
    union all select 'partner_fix_paid:' || c.id, 18, c.id::text from app.partner_correction c where c.paid_at is not null and not exists (select 1 from app.journal j where j.source_key = 'partner_fix_paid:' || c.id)
    union all select 'commission_paid:' || d.month || ':' || d.staff_id, 19, d.month || ':' || d.staff_id from app.commission_due d where d.paid_at is not null and not exists (select 1 from app.journal j where j.source_key = 'commission_paid:' || d.month || ':' || d.staff_id)
    union all select 'expense:' || e.id, 11,$n$);
select pg_temp.patch_fn('app.ledger_sweep(jsonb)'::regprocedure, $o$        when 13, 14, 15, 16 then$o$, $n$        when 17 then perform app.ledger_post(r.k, 'partner', app.ledger_day(c.approved_at), 'Correction', 'Correction of a partner statement: ' || c.reason,
            jsonb_build_array(jsonb_build_object('a', '6010', 'cents', c.cents), jsonb_build_object('a', '2300', 'party', c.partner_id, 'cents', -c.cents)), c.made_by) from app.partner_correction c where c.id = r.i::uuid;
        when 18 then perform app.ledger_post(r.k, 'partner', app.ledger_day(c.paid_at), c.paid_ref, 'Correction of a partner statement, settled',
            jsonb_build_array(jsonb_build_object('a', '2300', 'party', c.partner_id, 'cents', c.cents), jsonb_build_object('a', '1010', 'cents', -c.cents))) from app.partner_correction c where c.id = r.i::uuid and exists (select 1 from app.journal j where j.source_key = 'partner_fix:' || c.id);
        when 19 then perform app.ledger_post(r.k, 'commission', app.ledger_day(d.paid_at), d.paid_ref, 'Sales commission paid for ' || to_char(d.month, 'FMMonth YYYY'),
            jsonb_build_array(jsonb_build_object('a', '2210', 'party', d.staff_id, 'cents', d.cents), jsonb_build_object('a', '1010', 'cents', -d.cents)), d.paid_by)
          from app.commission_due d where d.month = split_part(r.i, ':', 1)::date and d.staff_id = split_part(r.i, ':', 2)::uuid and exists (select 1 from app.journal j where j.source_key = 'commission:' || d.month || ':' || d.staff_id);
        when 13, 14, 15, 16 then$n$);
-- the books post what the statement of the locked month said, also when a tier changes before the next sweep
select pg_temp.patch_fn('app.ledger_sweep(jsonb)'::regprocedure, $o$from app.commission_month c cross join lateral app.commission_rows(c.month) x$o$, $n$from app.commission_due x join app.commission_month c on c.month = x.month$n$);
select pg_temp.patch_fn('app.ledger_sweep(jsonb)'::regprocedure, $o$|| ': ' || x.name,$o$, $n$|| ': ' || (select name from app.staff where id = x.staff_id),$n$);
select pg_temp.patch_fn('app.ledger_sweep(jsonb)'::regprocedure, $o$from app.commission_rows(split_part(r.i, ':', 1)::date) x where x.staff_id = split_part(r.i, ':', 2)::uuid;$o$, $n$from app.commission_due x where x.month = split_part(r.i, ':', 1)::date and x.staff_id = split_part(r.i, ':', 2)::uuid;$n$);
select pg_temp.patch_fn('app.statement_lines(date)'::regprocedure, $o$from app.partner_earning, w where paid_at <@ w.r$o$, $n$from (select cents, paid_at from app.partner_earning union all select cents, paid_at from app.partner_correction) e, w where paid_at <@ w.r$n$);

-- ---------------------------------------------------------------- 5. the local admin moves no money here either
select pg_temp.patch_fn('app.door(uuid,text,text,text,jsonb)'::regprocedure, $o$'^(payout|invoice|expense|ledger|commission)_|^(partner_pay|statement_finalise)$' and p_name not in ('payout_fail', 'payout_awx_release')$o$,
  $n$'^(payout|invoice|expense|ledger|commission|partner_statement|partner_correction)_|^(partner_pay|statement_finalise)$' and p_name not in ('payout_fail', 'payout_awx_release', 'payout_run_out', 'payout_run_reopen', 'payout_run_close', 'partner_statement_reopen')$n$);
create trigger partner_statement_no_local_admin before update on app.partner_statement for each row
  when (app.staff_now() = '00000000-0000-4000-8000-00000000b6b6'::uuid and ((new.status is distinct from old.status and new.status in ('checked', 'approved')) or new.paid_at is distinct from old.paid_at)) execute function app.payout_no_local_admin();
create trigger payout_run_no_local_admin before update on app.payout_run for each row
  when (app.staff_now() = '00000000-0000-4000-8000-00000000b6b6'::uuid and new.status is distinct from old.status and new.status in ('prepared', 'approved')) execute function app.payout_no_local_admin();
create trigger payout_run_row_no_local_admin before update on app.payout_run_row for each row
  when (app.staff_now() = '00000000-0000-4000-8000-00000000b6b6'::uuid and new.state is distinct from old.state and new.state = 'paid') execute function app.payout_no_local_admin();
create trigger commission_due_no_local_admin before update on app.commission_due for each row
  when (app.staff_now() = '00000000-0000-4000-8000-00000000b6b6'::uuid and new.paid_at is distinct from old.paid_at) execute function app.payout_no_local_admin();
create trigger partner_correction_no_local_admin before insert on app.partner_correction for each row
  when (app.staff_now() = '00000000-0000-4000-8000-00000000b6b6'::uuid) execute function app.payout_no_local_admin();

-- ---------------------------------------------------------------- the door
insert into app.door_route (route, fn, roles, refusal) select c || ':' || n, 'app.' || n, array['finance'], 'This is for Finance and administrators.'
  from (values ('staff_read', 'partner_statements'), ('staff_read', 'partner_statement_get'), ('staff_do', 'partner_statement_draft'), ('staff_do', 'partner_statement_check'), ('staff_do', 'partner_statement_reopen'), ('staff_do', 'partner_correction_add'), ('staff_do', 'partner_correction_drop'),
    ('staff_read', 'payout_run_view'), ('staff_do', 'payout_run_start'), ('staff_do', 'payout_run_out'), ('staff_do', 'payout_run_back'), ('staff_do', 'payout_run_prepare'), ('staff_do', 'payout_run_reopen'), ('staff_do', 'payout_run_approve'), ('staff_do', 'payout_run_pay'), ('staff_do', 'payout_run_close')) v (c, n);
insert into app.door_route (route, fn) values ('admin_do:partner_statement_approve', 'app.partner_statement_approve'), ('admin_do:partner_statement_void', 'app.partner_statement_void');

do $$ declare t text; f regprocedure; begin
  foreach t in array array['partner_statement', 'partner_statement_line', 'partner_correction', 'commission_due', 'payout_run', 'payout_run_row'] loop
    execute format('alter table app.%I enable row level security', t); execute format('revoke all on app.%I from public, anon, authenticated', t);
  end loop;
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'app'::regnamespace and (p.proname ~ '^(partner_statement|partner_correction|payout_run)' or p.proname in ('partner_earning_wait', 'partner_statement_wait', 'partner_owed', 'partner_was_paid', 'partner_to_pay', 'partner_pay', 'commission_pay', 'commission_due_guard')) loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
  end loop;
end $$;
grant execute on function app.partner_statement_page(text, text), app.partner_statement_tick(), app.payout_run_tick() to service_role;
update app.schema_marker set version = 184, applied_at = now();
