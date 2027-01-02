-- 0184: receipts, paid back and repeating costs; a wrong step on a sale set right (almash REQ-150). See docs/changes/2027-01-02-0184_receipts_undo.md.
--   1. An expense carries a receipt (a photo or a PDF), who paid it, and the day that person was paid back. A monthly cost comes back by
--      itself as a draft that Finance confirm. On the first working day of a month one To do says what is missing.
--   2. Staff undo a step of a sale, or correct its time, with a reason: label sent, received, inspected, device returned.
-- Ideas from the reference platform (step override, handover time correction, undo of a return).
-- locks-ok: a column and an index on small tables, and an index on the part of the audit log that holds no row yet.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

insert into app.setting (key, value, label, grp, is_public) values
  ('expense_check_on', 'true', 'On the first working day of a month, one To do for Finance: expenses without a receipt and repeating costs that wait', 'accounting', false),
  ('expense_check_months', '12', 'Months back that an expense without a receipt is still asked about', 'accounting', false);

-- ---------------------------------------------------------------- 1. expenses
insert into app.ledger_account (code, name, type, cra_line, note) values ('2230', 'Owed to staff for expenses', 'liability', null, 'Costs a staff member paid with their own money, until they are paid back');
alter table app.expense
  add column paid_by uuid references app.staff (id),
  add column paid_back_on date, add column paid_back_from text check (paid_back_from in ('1010', '1020')), add column paid_back_by uuid references app.staff (id), add column paid_back_at timestamptz,
  add column back_n integer not null default 0,
  add column no_receipt_why text check (length(no_receipt_why) between 3 and 200),
  add constraint expense_paid_back_whole check ((paid_back_on is null) = (paid_back_from is null) and (paid_back_on is null or paid_by is not null));
create index expense_paid_by on app.expense (paid_by); create index expense_paid_back_by on app.expense (paid_back_by);

alter table app.document add column expense_id uuid references app.expense (id) on delete set null;
create index document_expense on app.document (expense_id) where expense_id is not null;
alter table app.document drop constraint document_kind_check;
alter table app.document add constraint document_kind_check check (kind in ('id_front', 'id_back', 'device_photo', 'intake_photo', 'label', 'return_label', 'bulk_list', 'other', 'test_shot', 'receipt'));

create table app.expense_repeat (
  id           uuid primary key default gen_random_uuid(),
  vendor       text not null check (length(vendor) between 2 and 120),
  category     text not null references app.expense_category (slug),
  amount_cents integer not null check (amount_cents > 0 and amount_cents <= 100000000),
  tax_cents    integer not null default 0 check (tax_cents >= 0 and tax_cents < amount_cents),
  paid_from    text not null check (paid_from in ('1010', '1020')),
  paid_by      uuid references app.staff (id),
  note         text check (length(note) <= 300),
  month_day    integer not null check (month_day between 1 and 31),
  next_on      date not null,
  stopped_at   timestamptz,
  stopped_by   uuid references app.staff (id),
  created_by   uuid references app.staff (id),
  created_at   timestamptz not null default now()
);
create index expense_repeat_category on app.expense_repeat (category); create index expense_repeat_paid_by on app.expense_repeat (paid_by);
create index expense_repeat_stopped_by on app.expense_repeat (stopped_by); create index expense_repeat_created_by on app.expense_repeat (created_by);
-- one row a month that came due. It is not in the books: only what Finance confirm becomes an expense.
create table app.expense_draft (
  id         uuid primary key default gen_random_uuid(),
  repeat_id  uuid not null references app.expense_repeat (id),
  due_on     date not null,
  decided_at timestamptz,
  decided_by uuid references app.staff (id),
  expense_id uuid references app.expense (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (repeat_id, due_on)
);
create index expense_draft_open on app.expense_draft (due_on) where decided_at is null; create index expense_draft_expense on app.expense_draft (expense_id); create index expense_draft_decided_by on app.expense_draft (decided_by);
alter table app.expense_repeat enable row level security; alter table app.expense_draft enable row level security;
revoke all on app.expense_repeat, app.expense_draft from public, anon, authenticated;

-- a person with their own money, never an agent or the local admin
create function app.expense_person(p text) returns uuid language plpgsql stable security definer set search_path = app, pg_temp as $$
declare v uuid;
begin
  if nullif(p, '') is null then return null; end if;
  select id into v from app.staff where id::text = p and active and email not like '%@agents.invalid' and id <> '00000000-0000-4000-8000-00000000b6b6';
  if v is null then raise exception 'Choose who paid from the list.' using errcode = 'P0001'; end if;
  return v;
end $$;
create function app.expense_month_day(p_month date, p_day integer) returns date language sql immutable set search_path = app, pg_temp as $$
  select date_trunc('month', p_month)::date + least(p_day, extract(day from date_trunc('month', p_month) + interval '1 month' - interval '1 day')::integer) - 1 $$;
create function app.expense_receipt(p_expense uuid) returns app.document language sql stable security definer set search_path = app, pg_temp as $$
  select d from app.document d where d.expense_id = p_expense and d.kind = 'receipt' and d.purged_at is null and d.purge_after is null order by d.created_at desc limit 1 $$;

select pg_temp.patch_fn('app.expense_add(jsonb)'::regprocedure, $o$v_id uuid;$o$, $n$v_id uuid; v_by uuid := app.expense_person(p ->> 'paid_by');$n$);
select pg_temp.patch_fn('app.expense_add(jsonb)'::regprocedure, $o$created_by, tax_cents, paid_from)$o$, $n$created_by, tax_cents, paid_from, paid_by)$n$);
select pg_temp.patch_fn('app.expense_add(jsonb)'::regprocedure, $o$coalesce(nullif(p ->> 'paid_from', ''), '1010')) returning id into v_id;$o$, $n$coalesce(nullif(p ->> 'paid_from', ''), '1010'), v_by) returning id into v_id;
  -- "comes back every month": the next one waits as a draft on the same day of the next month
  if coalesce((p ->> 'repeat')::boolean, false) then
    insert into app.expense_repeat (vendor, category, amount_cents, tax_cents, paid_from, paid_by, note, month_day, next_on, created_by)
      select e.vendor, e.category, e.amount_cents, e.tax_cents, e.paid_from, e.paid_by, e.note, extract(day from e.spent_on)::integer, app.expense_month_day((e.spent_on + interval '1 month')::date, extract(day from e.spent_on)::integer), e.created_by from app.expense e where e.id = v_id;
  end if;$n$);
select pg_temp.patch_fn('app.expense_add(jsonb)'::regprocedure, $o$  return jsonb_build_object('ok', true);$o$, $n$  perform app.live_bump(array['accounting']);
  return jsonb_build_object('ok', true, 'id', v_id);$n$);
select pg_temp.patch_fn('app.expense_remove(jsonb)'::regprocedure, $o$  perform app.ledger_reverse('expense:'$o$, $n$  if e.paid_back_on is not null then raise exception 'This one is marked as paid back. Undo that first.' using errcode = 'P0001'; end if;
  update app.document set purge_after = now() + interval '30 days' where expense_id = e.id and purged_at is null and purge_after is null;
  perform app.ledger_reverse('expense:'$n$);
select pg_temp.patch_fn('app.expense_remove(jsonb)'::regprocedure, $o$  return jsonb_build_object('ok', true);$o$, $n$  perform app.expense_check_done();
  return jsonb_build_object('ok', true);$n$);

-- The books: a cost a person paid is owed to that person, not taken from the bank. Paid back, it leaves the bank or the cash.
select pg_temp.patch_fn('app.ledger_sweep(jsonb)'::regprocedure, $o$jsonb_build_object('a', e.paid_from, 'cents', -e.amount_cents)$o$, $n$jsonb_build_object('a', case when e.paid_by is null then e.paid_from else '2230' end, 'party', e.paid_by, 'cents', -e.amount_cents)$n$);
select pg_temp.patch_fn('app.ledger_sweep(jsonb)'::regprocedure, $o$    union all select 'tip:' || t.id, 12,$o$, $n$    union all select 'expense_back:' || e.id || ':' || e.back_n, 20, e.id::text from app.expense e where e.paid_back_on is not null and not exists (select 1 from app.journal j where j.source_key = 'expense_back:' || e.id || ':' || e.back_n)
    union all select 'tip:' || t.id, 12,$n$);
select pg_temp.patch_fn('app.ledger_sweep(jsonb)'::regprocedure, $o$        when 13, 14, 15, 16 then$o$, $n$        when 20 then perform app.ledger_post(r.k, 'expense', e.paid_back_on, left(e.vendor, 80), 'Paid back to ' || coalesce(t.name, t.email) || ': ' || e.vendor,
            jsonb_build_array(jsonb_build_object('a', '2230', 'party', e.paid_by, 'cents', e.amount_cents), jsonb_build_object('a', e.paid_back_from, 'cents', -e.amount_cents)), e.paid_back_by)
          from app.expense e join app.staff t on t.id = e.paid_by where e.id = r.i::uuid and exists (select 1 from app.journal j where j.source_key = 'expense:' || e.id);
        when 13, 14, 15, 16 then$n$);
select pg_temp.patch_fn('app.ledger_sweep(jsonb)'::regprocedure, $o$('2000', '2210', '2300')$o$, $n$('2000', '2210', '2230', '2300')$n$);

create function app.expense_paid_back(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp set timezone = 'America/Toronto' as $$
declare e app.expense; v_on date := nullif(p ->> 'on', '')::date; v_from text := coalesce(nullif(p ->> 'from', ''), '1010');
begin
  select * into e from app.expense where id = (p ->> 'id')::uuid for update;
  if e.id is null then raise exception 'That expense was not found.' using errcode = 'P0001'; end if;
  if e.paid_by is null then raise exception 'The company paid this one. Nobody is to be paid back.' using errcode = 'P0001'; end if;
  if e.paid_by = app.staff_now() then raise exception 'Somebody else records that you were paid back.' using errcode = 'P0001'; end if;
  if e.paid_back_on is not null then raise exception 'This one is already marked as paid back.' using errcode = 'P0001'; end if;
  if v_on is null or v_on > current_date or v_on < e.spent_on then raise exception 'Give the day it was paid back: from the day of the expense until today.' using errcode = 'P0001'; end if;
  if v_from not in ('1010', '1020') then raise exception 'Choose how it was paid back.' using errcode = 'P0001'; end if;
  if exists (select 1 from app.ledger_period where month = date_trunc('month', v_on)::date and closed_at is not null) then raise exception '% is closed in the books. An Admin can reopen it.', to_char(v_on, 'FMMonth YYYY') using errcode = 'P0001'; end if;
  update app.expense set paid_back_on = v_on, paid_back_from = v_from, paid_back_by = app.staff_now(), paid_back_at = now() where id = e.id;
  perform app.ledger_sweep('{"no_statement": true, "limit": 50}'::jsonb);
  insert into app.audit_log (actor, action, subject, detail) values (app.staff_now()::text, 'expense_paid_back', e.id::text, jsonb_build_object('to', e.paid_by, 'on', v_on, 'from', v_from, 'cents', e.amount_cents));
  perform app.live_bump(array['accounting']);
  return jsonb_build_object('ok', true);
end $$;
create function app.expense_paid_back_undo(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare e app.expense;
begin
  select * into e from app.expense where id = (p ->> 'id')::uuid for update;
  if e.id is null or e.paid_back_on is null then raise exception 'This one is not marked as paid back.' using errcode = 'P0001'; end if;
  if e.paid_by = app.staff_now() then raise exception 'Somebody else changes this: it is your own money.' using errcode = 'P0001'; end if;
  perform app.ledger_reverse('expense_back:' || e.id || ':' || e.back_n, 'expense_unback:' || e.id || ':' || e.back_n, 'reversal', app.today_toronto(), 'Not paid back after all: ' || e.vendor, app.staff_now());
  update app.expense set paid_back_on = null, paid_back_from = null, paid_back_by = null, paid_back_at = null, back_n = back_n + 1 where id = e.id;
  insert into app.audit_log (actor, action, subject, detail) values (app.staff_now()::text, 'expense_paid_back_undo', e.id::text, jsonb_build_object('on', e.paid_back_on, 'from', e.paid_back_from, 'by', e.paid_back_by, 'cents', e.amount_cents));
  perform app.live_bump(array['accounting']);
  return jsonb_build_object('ok', true);
end $$;

-- The server stored the file (size cap, type from its bytes, a key it made). A new receipt takes the place of the old one, which leaves after 30 days.
create function app.expense_receipt_add(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare e app.expense; v_id uuid;
begin
  select * into e from app.expense where id = (p ->> 'id')::uuid for update;
  if e.id is null then raise exception 'That expense was not found.' using errcode = 'P0001'; end if;
  select id into v_id from app.document where storage_key = p ->> 'key' and expense_id = e.id and purged_at is null;
  if found then return jsonb_build_object('ok', true, 'id', v_id); end if;
  if coalesce(p ->> 'key', '') !~ '^receipts/[A-Za-z0-9/_.-]{8,200}$' or p ->> 'key' like '%..%' or p ->> 'content_type' not in ('application/pdf', 'image/jpeg', 'image/png') then raise exception 'Add a photo or a PDF of the receipt.' using errcode = 'P0001'; end if;
  update app.document set purge_after = now() + interval '30 days' where expense_id = e.id and kind = 'receipt' and purged_at is null and purge_after is null;
  insert into app.document (kind, expense_id, storage_key, content_type, bytes, sha256, by_staff) values ('receipt', e.id, p ->> 'key', p ->> 'content_type', (p ->> 'bytes')::integer, p ->> 'sha256', app.staff_now()) returning id into v_id;
  update app.expense set no_receipt_why = null where id = e.id and no_receipt_why is not null;
  insert into app.audit_log (actor, action, subject, detail) values (app.staff_now()::text, 'expense_receipt', e.id::text, jsonb_build_object('document', v_id));
  perform app.expense_check_done();
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;
create function app.expense_no_receipt(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v_why text := btrim(coalesce(p ->> 'why', ''));
begin
  if length(v_why) not between 3 and 200 then raise exception 'Say why there is no receipt, for example: bank fee on the statement.' using errcode = 'P0001'; end if;
  update app.expense e set no_receipt_why = v_why where e.id = (p ->> 'id')::uuid and (app.expense_receipt(e.id)).id is null;
  if not found then raise exception 'That expense was not found, or it has its receipt.' using errcode = 'P0001'; end if;
  insert into app.audit_log (actor, action, subject, detail) values (app.staff_now()::text, 'expense_no_receipt', p ->> 'id', jsonb_build_object('why', v_why));
  perform app.expense_check_done();
  return jsonb_build_object('ok', true);
end $$;
-- a receipt is for Finance and Admin, as the expense is
select pg_temp.patch_fn('app.document_open(uuid,uuid,uuid,text)'::regprocedure, $o$(d.kind in ('id_front', 'id_back') and v_role not in ('admin', 'finance'))$o$, $n$(d.kind in ('id_front', 'id_back', 'receipt') and v_role not in ('admin', 'finance'))$n$);

-- Finance confirm a draft: it becomes an expense like any other, and the next month starts from what they confirmed
create function app.expense_draft_confirm(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare f app.expense_draft; r app.expense_repeat; v jsonb; v_id uuid;
begin
  select * into f from app.expense_draft where id = (p ->> 'id')::uuid for update;
  if f.id is null or f.decided_at is not null then raise exception 'This one was already answered.' using errcode = 'P0001'; end if;
  select * into r from app.expense_repeat where id = f.repeat_id for update;
  if r.paid_by is not null and not exists (select 1 from app.staff where id = r.paid_by and active) then raise exception 'The person who pays this has left. Skip it, stop the repeat, and add the cost again.' using errcode = 'P0001'; end if;
  v := app.expense_add(jsonb_build_object('spent_on', coalesce(nullif(p ->> 'spent_on', ''), f.due_on::text), 'category', r.category, 'amount_cents', coalesce(nullif(p ->> 'amount_cents', ''), r.amount_cents::text),
    'tax_cents', case when p ? 'amount_cents' then coalesce(nullif(p ->> 'tax_cents', ''), '0') else r.tax_cents::text end, 'paid_from', r.paid_from, 'paid_by', r.paid_by, 'vendor', r.vendor, 'note', r.note));
  v_id := (v ->> 'id')::uuid;
  update app.expense_draft set decided_at = now(), decided_by = app.staff_now(), expense_id = v_id where id = f.id;
  update app.expense_repeat x set amount_cents = e.amount_cents, tax_cents = e.tax_cents from app.expense e where x.id = r.id and e.id = v_id and not exists (select 1 from app.expense_draft l where l.repeat_id = r.id and l.due_on > f.due_on and l.expense_id is not null);
  perform app.expense_check_done();
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;
create function app.expense_draft_skip(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
begin
  update app.expense_draft set decided_at = now(), decided_by = app.staff_now() where id = (p ->> 'id')::uuid and decided_at is null;
  if not found then raise exception 'This one was already answered.' using errcode = 'P0001'; end if;
  insert into app.audit_log (actor, action, subject, detail) values (app.staff_now()::text, 'expense_draft_skip', p ->> 'id', '{}');
  perform app.expense_check_done();
  return jsonb_build_object('ok', true);
end $$;
create function app.expense_repeat_stop(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
begin
  update app.expense_repeat set stopped_at = now(), stopped_by = app.staff_now() where id = (p ->> 'id')::uuid and stopped_at is null;
  if not found then raise exception 'That cost does not repeat any more.' using errcode = 'P0001'; end if;
  insert into app.audit_log (actor, action, subject, detail) values (app.staff_now()::text, 'expense_repeat_stop', p ->> 'id', '{}');
  return jsonb_build_object('ok', true);
end $$;

-- what Finance still have to do: the same list on the page, in the app and in the To do
create function app.expense_waiting() returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object(
    'drafts', (select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'due_on', f.due_on, 'vendor', r.vendor, 'category', c.label, 'amount_cents', r.amount_cents, 'tax_cents', r.tax_cents, 'paid_by', t.name) order by f.due_on desc, r.vendor), '[]')
      from app.expense_draft f join app.expense_repeat r on r.id = f.repeat_id join app.expense_category c on c.slug = r.category left join app.staff t on t.id = r.paid_by where f.decided_at is null),
    'missing', (select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'spent_on', e.spent_on, 'vendor', e.vendor, 'category', c.label, 'amount_cents', e.amount_cents) order by e.spent_on desc, e.created_at desc), '[]')
      from app.expense e join app.expense_category c on c.slug = e.category
      where e.no_receipt_why is null and e.spent_on >= (app.today_toronto() - make_interval(months => app.setting_num('expense_check_months', 12)::integer))::date
        and not exists (select 1 from app.document d where d.expense_id = e.id and d.kind = 'receipt' and d.purged_at is null and d.purge_after is null))) $$;
create function app.expense_check_done() returns void language plpgsql security definer set search_path = app, pg_temp as $$
begin
  if exists (select 1 from app.todo where done_at is null and source like 'expense_check:%') and app.expense_waiting() = '{"drafts": [], "missing": []}'::jsonb then
    update app.todo set done_at = now() where done_at is null and source like 'expense_check:%';
    perform app.live_bump(array['todos']);
  end if;
  perform app.live_bump(array['accounting']);
end $$;
-- the first weekday of the month that is not New Year's Day, Canada Day or Labour Day
create function app.first_working_day(p_month date) returns date language sql immutable set search_path = app, pg_temp as $$
  select min(d)::date from generate_series(date_trunc('month', p_month), date_trunc('month', p_month) + interval '7 days', interval '1 day') d
   where extract(isodow from d) < 6 and to_char(d, 'MM-DD') not in ('01-01', '07-01') and not (extract(month from d) = 9 and extract(isodow from d) = 1) $$;
create function app.expenses_tick(p_now timestamptz default now()) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare r app.expense_repeat; v_day date := (p_now at time zone 'America/Toronto')::date; v_first date := app.first_working_day((p_now at time zone 'America/Toronto')::date); w jsonb; n integer := 0; v_d integer; v_m integer; v_lines text; v_source text := 'expense_check:' || to_char(p_now at time zone 'America/Toronto', 'YYYY-MM');
begin
  for r in select * from app.expense_repeat where stopped_at is null and next_on <= v_day for update skip locked loop
    while r.next_on <= v_day loop
      insert into app.expense_draft (repeat_id, due_on) values (r.id, r.next_on) on conflict do nothing;
      n := n + 1; r.next_on := app.expense_month_day((date_trunc('month', r.next_on) + interval '1 month')::date, r.month_day);
    end loop;
    update app.expense_repeat set next_on = r.next_on where id = r.id;
  end loop;
  if n > 0 then perform app.live_bump(array['accounting']); end if;
  -- once a month, and still on the next days when the job did not run on the day itself
  if not app.setting_bool('expense_check_on', true) or v_day not between v_first and v_first + 3 or exists (select 1 from app.todo where source = v_source) then return jsonb_build_object('drafts', n, 'todo', false); end if;
  w := app.expense_waiting(); v_d := jsonb_array_length(w -> 'drafts'); v_m := jsonb_array_length(w -> 'missing');
  if v_d + v_m = 0 then return jsonb_build_object('drafts', n, 'todo', false); end if;
  select string_agg(l, E'\n' order by o) into v_lines from (
    select row_number() over () o, l from (
      (select 'Confirm: ' || (x ->> 'vendor') || ', ' || app.money((x ->> 'amount_cents')::integer) || ', ' || to_char((x ->> 'due_on')::date, 'FMMonth FMDD') l from jsonb_array_elements(w -> 'drafts') x limit 10)
      union all (select 'No receipt: ' || (x ->> 'vendor') || ', ' || app.money((x ->> 'amount_cents')::integer) || ', ' || to_char((x ->> 'spent_on')::date, 'FMMonth FMDD') from jsonb_array_elements(w -> 'missing') x limit 10)
      union all select 'The page shows them all.' where v_d > 10 or v_m > 10) a) b;
  update app.todo set done_at = p_now where done_at is null and source like 'expense_check:%';
  insert into app.todo (title, detail, due, priority, source, kind, role, url) values (
    concat_ws(' and ', case when v_m > 0 then v_m || case when v_m = 1 then ' expense has no receipt' else ' expenses have no receipt' end end, case when v_d > 0 then v_d || case when v_d = 1 then ' repeating cost waits' else ' repeating costs wait' end end),
    v_lines, v_day, 2, v_source, 'task', 'finance', '/staff/money?show=check');
  perform app.live_bump(array['todos']);
  return jsonb_build_object('drafts', n, 'todo', true);
end $$;
insert into app.todo_rule (src, role, url) values ('expense_check', 'finance', '/staff/money?show=check');

create function app.expense_more(e app.expense) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('receipt', (select jsonb_build_object('id', d.id, 'pdf', d.content_type = 'application/pdf') from app.expense_receipt(e.id) d where d.id is not null), 'no_receipt_why', e.no_receipt_why, 'tax_cents', e.tax_cents,
    'paid_by', (select coalesce(name, email) from app.staff where id = e.paid_by), 'mine', coalesce(e.paid_by = app.staff_now(), false), 'paid_back_on', e.paid_back_on, 'paid_back_by', (select coalesce(name, email) from app.staff where id = e.paid_back_by)) $$;
select pg_temp.patch_fn('app.money_view(jsonb)'::regprocedure, $o$'note', e.note) order by$o$, $n$'note', e.note) || app.expense_more(e) order by$n$);
select pg_temp.patch_fn('app.money_view(jsonb)'::regprocedure, $o$    'months', (select$o$, $n$    'waiting', app.expense_waiting(),
    'repeats', (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'vendor', r.vendor, 'category', c.label, 'amount_cents', r.amount_cents, 'next_on', r.next_on, 'paid_by', t.name) order by r.next_on, r.vendor), '[]')
      from app.expense_repeat r join app.expense_category c on c.slug = r.category left join app.staff t on t.id = r.paid_by where r.stopped_at is null),
    'people', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', coalesce(name, email)) order by coalesce(name, email)), '[]') from app.staff where active and email not like '%@agents.invalid' and id <> '00000000-0000-4000-8000-00000000b6b6'),
    'months', (select$n$);

-- ---------------------------------------------------------------- 2. a wrong step on a sale
-- The way back is not in app.sale_flow: only app.sale_step_undo opens it, for its one sale.
select pg_temp.patch_fn('app.sale_flow_guard()'::regprocedure, $o$    if not exists (select 1 from app.sale_flow where from_status = old.status and to_status = new.status) then$o$,
  $n$    if coalesce(current_setting('app.step_undo', true), '') <> new.id::text and not exists (select 1 from app.sale_flow where from_status = old.status and to_status = new.status) then$n$);
-- a discount code in percent may be worth less after the inspection: what it was is kept, so an undone inspection gives it back
select pg_temp.patch_fn('app.intake_finish(jsonb)'::regprocedure, $o$jsonb_build_object('bonus_code_cents', o.now)$o$, $n$jsonb_build_object('bonus_code_cents', o.now, 'bonus_code_was', o.was)$n$);
create index audit_log_step_fix on app.audit_log (subject, at desc) where action in ('sale_step_undo', 'sale_step_move');

create function app.sale_step_at(s app.sale, p_step text) returns timestamptz language sql immutable set search_path = app, pg_temp as $$
  select case p_step when 'label' then s.label_sent_at when 'received' then s.received_at when 'inspected' then s.inspected_at when 'returned' then s.returned_at end $$;
create function app.sale_step_name(s app.sale, p_step text) returns text language sql immutable set search_path = app, pg_temp as $$
  select case p_step when 'label' then 'Label sent' when 'received' then case when s.route = 'dropoff' then 'Drop-off done' else 'Received' end when 'inspected' then 'Inspected' when 'returned' then 'Device returned' end $$;
create function app.sale_step_last(s app.sale) returns text language sql immutable set search_path = app, pg_temp as $$
  select case when s.returned_at is not null then 'returned' when s.inspected_at is not null then 'inspected' when s.received_at is not null then 'received' when s.label_sent_at is not null and s.status <> 'dropoff_booked' then 'label' end $$;

-- Who may change the step: the roles that may do it, on the day it was recorded; after that an Admin. Null when this person may.
create function app.sale_step_closed(s app.sale, p_step text) returns text language plpgsql stable security definer set search_path = app, pg_temp as $$
declare v_at timestamptz := app.sale_step_at(s, p_step); v_rec timestamptz;
begin
  if v_at is null then return 'That step is not done on this sale.'; end if;
  if app.role_now() = 'admin' then return null; end if;
  if app.role_now() is distinct from 'intake' and not (p_step = 'label' and app.role_now() = 'sales') then return 'This step belongs to Intake. Ask them or an Admin.'; end if;
  -- the day it was pressed, also when its time was corrected since
  select greatest(v_at, max(h.at)) into v_rec from app.sale_history h where h.sale_id = s.id
     and h.to_status = any (case p_step when 'label' then array['label_sent'] when 'received' then array['received'] when 'inspected' then array['inspected', 'final_offer_sent', 'return_due'] else array['returned'] end)
     and exists (select 1 from app.sale_flow f where f.from_status = h.from_status and f.to_status = h.to_status);
  if app.ledger_day(coalesce(v_rec, v_at)) <> app.today_toronto() then return 'This was recorded on ' || app.day_text(coalesce(v_rec, v_at)) || '. After that day only an Admin changes it.'; end if;
  return null;
end $$;

-- Why a step cannot be undone, in plain words. Null when it can.
create function app.sale_step_stays(s app.sale, p_step text) returns text language plpgsql stable security definer set search_path = app, pg_temp as $$
declare v_at timestamptz := app.sale_step_at(s, p_step); v_last text := app.sale_step_last(s);
begin
  if v_at is null then return 'That step is not done on this sale.'; end if;
  if s.paid_at is not null or s.status in ('paid_out', 'closed') or exists (select 1 from app.payout where sale_id = s.id and (status = 'sent' or sent_at is not null)) then return 'Money was paid on this sale, so its steps stay. An Admin records a correction after the payout instead.'; end if;
  if v_last is null then return 'A drop-off was booked after it, so the label no longer counts.'; end if;
  if p_step is distinct from v_last then return 'A later step depends on it. Undo "' || app.sale_step_name(s, v_last) || '" first.'; end if;
  if s.status in ('cancelled', 'declined', 'expired') then return 'This sale has ended.'; end if;
  if exists (select 1 from app.agreement where sale_id = s.id and signed_at > v_at) or exists (select 1 from app.deduction_acceptance where sale_id = s.id and signed_at > v_at) then return 'The seller signed after this step, so it stays.'; end if;
  if p_step = 'inspected' then
    if s.final_decided_at is not null or s.status = 'final_offer_accepted' then return 'The seller has answered the final offer, so the inspection stays.'; end if;
    if exists (select 1 from app.payout where sale_id = s.id and awx_queued_at is not null) then return 'The payout is on its way through Airwallex. An Admin takes it off Airwallex first.'; end if;
    if exists (select 1 from app.payout where sale_id = s.id and status in ('ready', 'approved', 'failed')) and app.role_now() is distinct from 'admin' then return 'Finance has prepared this payout. An Admin can undo the inspection.'; end if;
    if exists (select 1 from app.tip where sale_id = s.id) then return 'The seller left a tip from this payout, so the inspection stays.'; end if;
  end if;
  if p_step in ('received', 'inspected') and exists (select 1 from app.resale_item i join app.sale_device d on d.id = i.sale_device_id where d.sale_id = s.id) then return 'A device of this sale is in the shop already.'; end if;
  if p_step = 'received' and (exists (select 1 from app.sale_device where sale_id = s.id and graded_at is not null)
      or exists (select 1 from app.checklist_run r join app.sale_device d on d.id = r.subject_id where r.subject_kind = 'sale_device' and r.stage = 'staff' and d.sale_id = s.id)) then return 'The inspection of a device of this sale has started, so the device is here.'; end if;
  if p_step = 'returned' and s.lead_id is not null and exists (select 1 from app.sale o where o.lead_id = s.lead_id and o.id <> s.id and not app.sale_over(o.status)) then return 'The same request has a new sale. That one counts now.'; end if;
  return null;
end $$;

create function app.sale_steps(s app.sale) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('step', k, 'name', app.sale_step_name(s, k), 'at', app.sale_step_at(s, k), 'last', k = app.sale_step_last(s), 'closed', app.sale_step_closed(s, k), 'stays', app.sale_step_stays(s, k)) order by o desc), '[]')
    from unnest(array['label', 'received', 'inspected', 'returned']) with ordinality u (k, o) where app.sale_step_at(s, k) is not null $$;

-- What is still waiting to leave about the wrong step is stopped: email, text and phone alert. What was sent stays on record, and its
-- key is set aside, so the right step sends its message again. Answers whether the first message had left already.
create function app.sale_step_hush(s app.sale, p_codes text[]) returns boolean language plpgsql security definer set search_path = app, pg_temp as $$
declare v_sent boolean;
begin
  select exists (select 1 from app.notification_outbox where code = p_codes[1] and vars ->> 'sale_id' = s.id::text and (status = 'sent' or claimed_at is not null and status = 'queued') and dedupe_key not like '%:undone:%') into v_sent;
  update app.notification_outbox set status = case when status = 'queued' then 'suppressed' else status end, last_error = case when status = 'queued' then 'The step was undone' else last_error end, dedupe_key = dedupe_key || ':undone:' || id
   where code = any (p_codes) and vars ->> 'sale_id' = s.id::text and coalesce(dedupe_key, '') not like '%:undone:%';
  update app.text_outbox set status = 'dropped', outcome = 'The step was undone' where sale_id = s.id and code = any (p_codes) and status = 'queued';
  update app.push_outbox o set status = 'dropped', error = 'The step was undone' from app.seller_notice n, app.push_device d
   where n.seller_id = s.seller_id and n.code = any (p_codes) and n.dedupe_key like '%' || s.id || '%' and d.id = o.device_id and d.seller_id = n.seller_id and o.status = 'queued' and o.payload ->> 'tag' = n.code
     and o.payload ->> 'url' = app.push_path(coalesce(n.link, '/account/updates?on=' || n.id));
  -- the seller's list of updates does not keep saying what did not happen
  delete from app.seller_notice where seller_id = s.seller_id and code = any (p_codes) and dedupe_key like '%' || s.id || '%';
  return v_sent;
end $$;

-- A reminder by days since the label left is not sent for days that passed before this change.
create function app.label_reminders_past(p_at timestamptz, p_had integer) returns integer language sql stable security definer set search_path = app, pg_temp as $$
  select greatest(coalesce(p_had, 0), least(2, case when app.setting_num('label_reminder_days', 3) > 0 then greatest(floor(extract(epoch from now() - p_at) / 86400 / app.setting_num('label_reminder_days', 3)), 0)::integer else 0 end)) $$;

create function app.sale_step_undo(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare s app.sale; o app.sale; v_step text := p ->> 'step'; v_why text := btrim(coalesce(p ->> 'reason', '')); v_no text; v_back text; v_sent boolean; v_pay app.payout; v_name text; v_keys text[];
begin
  select * into s from app.sale where id = (p ->> 'id')::uuid for update;
  if s.id is null then raise exception 'That sale was not found.' using errcode = 'P0001'; end if;
  if coalesce(v_step, '') not in ('label', 'received', 'inspected', 'returned') then raise exception 'Choose the step.' using errcode = 'P0001'; end if;
  v_no := coalesce(app.sale_step_closed(s, v_step), app.sale_step_stays(s, v_step));
  if v_no is not null then raise exception '%', v_no using errcode = 'P0001'; end if;
  if length(v_why) not between 3 and 300 then raise exception 'Say what was wrong. It is kept with your name.' using errcode = 'P0001'; end if;
  o := s; v_name := app.sale_step_name(s, v_step);
  perform set_config('app.step_undo', s.id::text, true);
  if v_step = 'label' then
    v_sent := app.sale_step_hush(s, array['device_label_ready', 'label_reminder']);
    -- a drop-off that was booked before still stands when the seller never heard of the label
    select h.from_status into v_back from app.sale_history h where h.sale_id = s.id and h.to_status = 'label_sent' order by h.at desc, h.id desc limit 1;
    if v_back is distinct from 'dropoff_booked' or v_sent or s.dropoff_at is null then v_back := 'accepted'; end if;
    update app.sale set status = v_back, route = case when v_back = 'dropoff_booked' then 'dropoff' else route end, label_carrier = null, label_tracking = null, label_sent_at = null, label_reminders = 0,
      dropoff_at = case when v_back = 'dropoff_booked' then dropoff_at end where id = s.id returning * into s;
    -- the file of the wrong label must not open beside the next one
    update app.document set purge_after = now() where sale_id = s.id and kind = 'label' and purged_at is null;
  elsif v_step = 'received' then
    perform app.sale_step_hush(s, array['device_received']);
    select h.from_status into v_back from app.sale_history h where h.sale_id = s.id and h.to_status = 'received' and h.from_status in ('accepted', 'label_sent', 'dropoff_booked') order by h.at desc, h.id desc limit 1;
    update app.sale set status = coalesce(v_back, 'accepted'), received_at = null, received_by = null, label_reminders = case when v_back = 'label_sent' then app.label_reminders_past(label_sent_at, label_reminders) else label_reminders end where id = s.id returning * into s;
    delete from app.record_chase where sale_id = s.id;
  elsif v_step = 'inspected' then
    perform app.sale_step_hush(s, array[case s.status when 'inspected' then 'device_inspected_ok' when 'return_due' then 'device_return_started' else 'final_offer_ready' end, 'device_inspected_ok', 'final_offer_ready', 'final_offer_reminder', 'device_return_started', 'staff_payout_due', 'staff_payout_late']);
    for v_pay in select * from app.payout where sale_id = s.id and kind = 'payout' and status <> 'void' for update loop
      update app.payout set status = 'void', note = left(concat_ws('. ', note, 'Cancelled: the inspection was undone'), 300) where id = v_pay.id;
      update app.alert set read_at = now() where url = '/staff/payouts?on=' || v_pay.id and read_at is null;
      if v_pay.status <> 'due' then
        insert into app.todo (title, detail, due, priority, source, role, url) values ('Do not pay ' || s.code || ': its inspection was undone', 'The payout of ' || app.money(v_pay.amount_cents) || ' is cancelled. A new one comes when the inspection is finished again.', app.today_toronto(), 1, 'payout_undone:' || v_pay.id, 'finance', '/staff/sales/' || s.id);
      end if;
    end loop;
    update app.sale set status = 'received', inspected_at = null, final_cents = null, final_offer_reason = null, final_offer_at = null, final_offer_reminded_at = null, return_reason = null, return_due_by = null,
      bonus_cents = case when choices ? 'bonus_code_was' then bonus_cents - coalesce((choices ->> 'bonus_code_cents')::integer, 0) + (choices ->> 'bonus_code_was')::integer else bonus_cents end,
      choices = case when choices ? 'bonus_code_was' then (choices - 'bonus_code_was') || jsonb_build_object('bonus_code_cents', (choices ->> 'bonus_code_was')::integer) else choices end where id = s.id returning * into s;
  else
    perform app.sale_step_hush(s, array['device_returned']);
    update app.sale set status = 'return_due', returned_at = null, return_tracking = null, closed_at = null where id = s.id returning * into s;
  end if;
  perform set_config('app.step_undo', '', true);
  -- the To dos of the wrong step close, the one of the step before opens again
  update app.todo set done_at = now() where done_at is null and source = any (case v_step when 'received' then array['sale_inspect:' || s.id, 'sale_evidence:' || s.id, 'sale_records:' || s.id, 'sale_wipe:' || s.id] when 'inspected' then array['sale_return:' || s.id, 'sale_evidence:' || s.id] else '{}' end);
  if s.status = 'accepted' then
    insert into app.todo (title, due, priority, source, kind, role, url) values (case s.route when 'dropoff' then 'Book the drop-off for ' when 'pickup' then 'Book the courier pickup for ' else 'Send the prepaid label for ' end || s.code, app.today_toronto(), 1, 'sale_route:' || s.id, 'sale', 'intake', '/staff/sales/' || s.id) on conflict do nothing;
  elsif s.status = 'received' then
    insert into app.todo (title, due, priority, source, kind, role, url) values ('Inspect ' || s.code || ': ' || s.title, app.today_toronto(), 1, 'sale_inspect:' || s.id, 'sale', 'intake', '/staff/sales/' || s.id) on conflict do nothing;
    perform app.deduction_todo_sync(s.id);
  elsif s.status = 'return_due' then
    insert into app.todo (title, due, priority, source, kind, role, url) values ('Send back ' || s.code, greatest(s.return_due_by, app.today_toronto()), 1, 'sale_return:' || s.id, 'sale', 'intake', '/staff/sales/' || s.id) on conflict do nothing;
  end if;
  v_keys := array['status', 'route', 'label_carrier', 'label_tracking', 'label_sent_at', 'dropoff_at', 'received_at', 'received_by', 'inspected_at', 'final_cents', 'bonus_cents', 'final_offer_reason', 'return_reason', 'return_due_by', 'returned_at', 'return_tracking'];
  insert into app.audit_log (actor, action, subject, detail) values (app.staff_now()::text, 'sale_step_undo', s.code, jsonb_build_object('step', v_step, 'name', v_name, 'reason', v_why,
    'before', (select jsonb_object_agg(key, value) from jsonb_each(to_jsonb(o)) where key = any (v_keys) and value is distinct from to_jsonb(s) -> key),
    'after', (select jsonb_object_agg(key, value) from jsonb_each(to_jsonb(s)) where key = any (v_keys) and value is distinct from to_jsonb(o) -> key)));
  perform app.emit('sale.step_undone', 'sale', s.id::text, jsonb_build_object('step', v_step), v_name || ' was undone on ' || s.code, '/staff/sales/' || s.id);
  if v_step = 'inspected' then perform app.ledger_sweep('{"no_statement": true, "limit": 50}'::jsonb); end if;
  perform app.live_bump(array['sales', 'todos', 'intake', 'payouts', 'alerts']);
  return jsonb_build_object('ok', true, 'status', s.status);
end $$;

-- The right time of a step that was pressed late. Nothing else on the sale moves, and nobody is written to.
create function app.sale_step_move(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare s app.sale; v_step text := p ->> 'step'; v_why text := btrim(coalesce(p ->> 'reason', '')); v_no text; v_raw text := btrim(coalesce(p ->> 'at', '')); v_at timestamptz; v_old timestamptz; v_from timestamptz; v_to timestamptz; v_signed timestamptz;
begin
  select * into s from app.sale where id = (p ->> 'id')::uuid for update;
  if s.id is null then raise exception 'That sale was not found.' using errcode = 'P0001'; end if;
  if coalesce(v_step, '') not in ('label', 'received', 'inspected', 'returned') then raise exception 'Choose the step.' using errcode = 'P0001'; end if;
  v_no := app.sale_step_closed(s, v_step);
  if v_no is not null then raise exception '%', v_no using errcode = 'P0001'; end if;
  begin
    v_at := case when v_raw ~ '(Z|[+-][0-9]{2}:?[0-9]{2})$' then v_raw::timestamptz when v_raw ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}[T ][0-9]{1,2}:[0-9]{2}' then v_raw::timestamp at time zone 'America/Toronto' end;
  exception when others then v_at := null; end;
  if v_at is null then raise exception 'Give the day and the time it really happened.' using errcode = 'P0001'; end if;
  if length(v_why) not between 3 and 300 then raise exception 'Say why the time changes. It is kept with your name.' using errcode = 'P0001'; end if;
  v_old := app.sale_step_at(s, v_step);
  v_from := case v_step when 'label' then s.accepted_at when 'received' then greatest(s.accepted_at, s.label_sent_at) when 'inspected' then s.received_at else greatest(s.inspected_at, s.final_decided_at) end;
  v_to := case v_step when 'label' then s.received_at when 'received' then s.inspected_at when 'inspected' then least(s.final_decided_at, s.paid_at, s.returned_at) end;
  if v_at > now() then raise exception 'That time has not come yet.' using errcode = 'P0001'; end if;
  -- a form knows minutes, the step before may carry seconds
  if v_at < date_trunc('minute', v_from) then raise exception 'The step before it was on %. Give a later time.', to_char(v_from at time zone 'America/Toronto', 'FMMonth FMDD, FMHH12:MI am') using errcode = 'P0001'; end if;
  if v_at > v_to then raise exception 'The step after it was on %. Give an earlier time.', to_char(v_to at time zone 'America/Toronto', 'FMMonth FMDD, FMHH12:MI am') using errcode = 'P0001'; end if;
  -- what the seller signed after this step stays after it, or the step could be undone under their signature
  select min(x.signed_at) into v_signed from (select signed_at from app.agreement where sale_id = s.id union all select signed_at from app.deduction_acceptance where sale_id = s.id) x where x.signed_at > v_old;
  if v_at >= v_signed then raise exception 'The seller signed on %. Give an earlier time.', to_char(v_signed at time zone 'America/Toronto', 'FMMonth FMDD, FMHH12:MI am') using errcode = 'P0001'; end if;
  v_at := greatest(v_at, v_from);
  update app.sale set label_sent_at = case when v_step = 'label' then v_at else label_sent_at end, label_reminders = case when v_step = 'label' then app.label_reminders_past(v_at, label_reminders) else label_reminders end,
    received_at = case when v_step = 'received' then v_at else received_at end, inspected_at = case when v_step = 'inspected' then v_at else inspected_at end,
    returned_at = case when v_step = 'returned' then v_at else returned_at end, closed_at = case when v_step = 'returned' then v_at else closed_at end where id = s.id;
  insert into app.audit_log (actor, action, subject, detail) values (app.staff_now()::text, 'sale_step_move', s.code, jsonb_build_object('step', v_step, 'name', app.sale_step_name(s, v_step), 'reason', v_why, 'before', jsonb_build_object('at', v_old), 'after', jsonb_build_object('at', v_at)));
  perform app.emit('sale.step_moved', 'sale', s.id::text, jsonb_build_object('step', v_step), 'The time of "' || app.sale_step_name(s, v_step) || '" was corrected on ' || s.code, '/staff/sales/' || s.id);
  perform app.live_bump(array['sales', 'intake']);
  return jsonb_build_object('ok', true);
end $$;

select pg_temp.patch_fn('app.sale_get(jsonb)'::regprocedure, $o$jsonb_build_object('to', h.to_status, 'at', h.at,$o$,
  $n$jsonb_build_object('to', h.to_status, 'at', h.at, 'undone', case when h.from_status is not null and not exists (select 1 from app.sale_flow f where f.from_status = h.from_status and f.to_status = h.to_status) then h.from_status end,$n$);
select pg_temp.patch_fn('app.sale_get(jsonb)'::regprocedure, $o$    'notes', (select$o$, $n$    'steps', app.sale_steps(s), 'step_fixes', (select coalesce(jsonb_agg(jsonb_build_object('at', l.at, 'by', coalesce((select name from app.staff where id::text = l.actor), 'Staff'), 'undo', l.action = 'sale_step_undo', 'name', l.detail ->> 'name', 'reason', l.detail ->> 'reason',
        'was', case when l.action = 'sale_step_move' then l.detail #>> '{before,at}' end, 'now', l.detail #>> '{after,at}') order by l.at desc), '[]'::jsonb) from app.audit_log l where l.subject = s.code and l.action in ('sale_step_undo', 'sale_step_move')),
    'notes', (select$n$);

insert into app.door_route (route, fn, roles, refusal)
  select 'staff_do:' || n, 'app.' || n, array['finance'], 'This is for Finance and administrators.' from unnest(array['expense_paid_back', 'expense_paid_back_undo', 'expense_receipt_add', 'expense_no_receipt', 'expense_draft_confirm', 'expense_draft_skip', 'expense_repeat_stop']) n
  union all select 'staff_do:' || n, 'app.' || n, array['intake', 'sales'], 'This is for Intake, Sales and administrators.' from unnest(array['sale_step_undo', 'sale_step_move']) n;

do $$ declare f regprocedure; begin
  foreach f in array array['app.expense_person(text)', 'app.expense_month_day(date,integer)', 'app.expense_receipt(uuid)', 'app.expense_paid_back(jsonb)', 'app.expense_paid_back_undo(jsonb)', 'app.expense_receipt_add(jsonb)', 'app.expense_no_receipt(jsonb)', 'app.expense_draft_confirm(jsonb)',
      'app.expense_draft_skip(jsonb)', 'app.expense_repeat_stop(jsonb)', 'app.expense_waiting()', 'app.expense_check_done()', 'app.first_working_day(date)', 'app.expenses_tick(timestamptz)', 'app.expense_more(app.expense)', 'app.sale_step_at(app.sale,text)', 'app.sale_step_name(app.sale,text)',
      'app.sale_step_last(app.sale)', 'app.sale_step_closed(app.sale,text)', 'app.sale_step_stays(app.sale,text)', 'app.sale_steps(app.sale)', 'app.sale_step_hush(app.sale,text[])', 'app.label_reminders_past(timestamptz,integer)', 'app.sale_step_undo(jsonb)', 'app.sale_step_move(jsonb)']::regprocedure[] loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
  end loop;
end $$;
grant execute on function app.expenses_tick(timestamptz) to service_role;
update app.schema_marker set version = 184, applied_at = now();
