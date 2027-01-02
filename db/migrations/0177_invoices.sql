-- 0177 Invoices (almash REQ-150; from the reference platform's 0547_partner_invoices). Finance and an Admin write an invoice to any
-- person or company: a resale buyer, a business, a partner. docs/changes/2027-01-02-0177_invoices.md. Test: db/tests/99_zzzzzzzz_invoices.sql.
--   app.invoice           one invoice: its number (given when it is first sent, with no gaps), its private link, draft, sent or void
--   app.invoice_version   what it says. A sent version never changes: a change is a new version beside it, and the old one stays
--   app.invoice_line      the lines of a version; a line may name a shop device that was sold
--   app.invoice_payment   money received on it. A mistake is undone, never deleted
-- Partly paid, paid and late follow from the payments and the date. Nothing here is ever deleted.
-- Different from the source: any recipient, versions, numbers without gaps, cents, and the books.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

insert into app.setting (key, value, label, grp, is_public) values
  ('invoice_from_name', '""', 'Legal name on invoices (empty uses the business name)', 'invoices', false),
  ('invoice_hst_number', '""', 'GST/HST number on invoices, like 123456789 RT0001. An invoice that charges HST is refused until this is filled in', 'invoices', false),
  ('invoice_hst_on', 'true', 'A new invoice line charges HST (the rate is under Accounting). Each line can be changed', 'invoices', false),
  ('invoice_due_days', '14', 'Days to pay an invoice when no due date is chosen (0 to 120)', 'invoices', false),
  ('invoice_etransfer_email', '""', 'Email address buyers send an Interac e-Transfer to (shown on every invoice)', 'invoices', false),
  ('invoice_bank_text', '""', 'How to pay by bank transfer, in your words (shown on every invoice; empty hides it)', 'invoices', false),
  ('invoice_cash_on', 'false', 'Finance may record a cash payment on an invoice', 'invoices', false),
  ('invoice_remind_before_days', '3', 'Days before the due date that one reminder goes out (0 sends none)', 'invoices', false),
  ('invoice_remind_after_days', '7', 'Days between reminders after the due date (0 sends none)', 'invoices', false),
  ('invoice_remind_max', '3', 'Most reminders after the due date for one invoice', 'invoices', false);
insert into app.notification_type (code, audience, category, label) values
  ('invoice_sent', 'seller', 'transactional', 'An invoice, or its new version'),
  ('invoice_reminder', 'seller', 'transactional', 'An invoice is due or late'),
  ('invoice_receipt', 'seller', 'transactional', 'A payment on an invoice arrived'),
  ('invoice_cancelled', 'seller', 'transactional', 'An invoice is cancelled');
insert into app.todo_rule (src, role, url) values ('invoice', 'finance', '/staff/invoices');
insert into app.ledger_account (code, name, type, cra_line, note, active) values
  ('1100', 'Invoices to collect', 'asset', null, 'Invoices sent and not paid yet', true),
  ('4100', 'Invoiced income', 'revenue', '101', 'Invoices before tax, without devices sold in the shop', true);

create table app.invoice (
  id              uuid primary key default gen_random_uuid(),
  number          integer unique check (number > 0),
  token           text not null unique default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  status          text not null default 'draft' check (status in ('draft', 'sent', 'void')),
  version         integer,                       -- the version that counts (null until it is sent)
  lead_id         uuid references app.lead (id) on delete set null,
  partner_id      uuid references app.partner (id) on delete set null,
  created_by      uuid references app.staff (id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  made_of         text,                          -- what was typed, so a double press makes one invoice
  sent_to         text,                          -- where the emails go; null: handed over by Finance
  mailed_at       timestamptz,
  reminded_before boolean not null default false,
  reminders_after integer not null default 0,
  reminded_on     date,
  voided_at       timestamptz,
  void_reason     text check (length(void_reason) <= 300),
  check ((status = 'draft') = (number is null and version is null) or status = 'void'),
  check ((status = 'void') = (voided_at is not null))
);
create index invoice_newest on app.invoice (created_at desc);
create index invoice_lead on app.invoice (lead_id);
create index invoice_partner on app.invoice (partner_id);
create index invoice_created_by on app.invoice (created_by, created_at);
comment on table app.invoice is 'An invoice to a buyer, a business or a partner (0177). Never deleted: a wrong one is void.';

create table app.invoice_version (
  id             uuid primary key default gen_random_uuid(),
  invoice_id     uuid not null references app.invoice (id),
  version        integer not null check (version > 0),
  to_name        text check (length(to_name) <= 120),
  to_company     text check (length(to_company) <= 120),
  to_email       text check (to_email = lower(to_email) and length(to_email) <= 200 and to_email ~ '^[^@[:space:]<>"]+@[^@[:space:]<>"]+\.[^@[:space:]<>"]+$'),
  to_address     text check (length(to_address) <= 300),
  due_on         date,
  notes          text check (length(notes) <= 2000),
  hst_bps        integer not null check (hst_bps between 0 and 3000),
  subtotal_cents integer not null default 0,
  hst_cents      integer not null default 0,
  total_cents    integer not null default 0,
  saved_by       uuid references app.staff (id) on delete set null,
  saved_at       timestamptz not null default now(),
  issued_at      timestamptz,                    -- null: not sent yet, and only then it may change
  issued_on      date,
  issued_by      uuid references app.staff (id) on delete set null,
  from_name      text,
  from_address   text,
  hst_number     text,
  unique (invoice_id, version),
  check (total_cents = subtotal_cents + hst_cents),
  check (issued_at is null or (issued_on is not null and due_on is not null and total_cents > 0 and from_name is not null and (hst_cents = 0 or hst_number is not null)))
);
create unique index invoice_version_open on app.invoice_version (invoice_id) where issued_at is null;
create index invoice_version_saved_by on app.invoice_version (saved_by);
create index invoice_version_issued_by on app.invoice_version (issued_by);
comment on table app.invoice_version is 'What an invoice says (0177). A sent version is frozen; a change is the next version.';

create table app.invoice_line (
  id           bigint generated always as identity primary key,
  version_id   uuid not null references app.invoice_version (id) on delete cascade,
  n            integer not null,
  description  text not null check (length(btrim(description)) between 1 and 300),
  quantity     numeric(9, 2) not null check (quantity > 0),
  unit_cents   integer not null,
  hst          boolean not null,
  amount_cents integer not null,
  item_id      uuid references app.resale_item (id),
  unique (version_id, n)
);
create index invoice_line_item on app.invoice_line (item_id) where item_id is not null;
comment on table app.invoice_line is 'The lines of an invoice version (0177). item_id: a device sold in the shop, so the books count that sale once.';

create table app.invoice_payment (
  id           uuid primary key default gen_random_uuid(),
  invoice_id   uuid not null references app.invoice (id),
  method       text not null check (method in ('etransfer', 'bank', 'cash')),
  amount_cents integer not null check (amount_cents > 0),
  received_on  date not null,
  reference    text check (length(reference) <= 120),
  recorded_by  uuid references app.staff (id) on delete set null,
  recorded_at  timestamptz not null default now(),
  undone_at    timestamptz,
  undone_by    uuid references app.staff (id) on delete set null,
  undone_why   text check (length(undone_why) <= 300),
  check ((undone_at is null) = (undone_why is null))
);
create index invoice_payment_invoice on app.invoice_payment (invoice_id, received_on);
create index invoice_payment_recorded_by on app.invoice_payment (recorded_by);
create index invoice_payment_undone_by on app.invoice_payment (undone_by);
comment on table app.invoice_payment is 'Money received on an invoice (0177). A mistake is undone with a reason and stays in the list.';

-- ---------------------------------------------------------------- what never changes
create function app.invoice_guard() returns trigger language plpgsql set search_path = app, pg_temp as $$
begin
  if tg_op = 'TRUNCATE' or (tg_op = 'DELETE' and tg_table_name in ('invoice', 'invoice_payment')) then raise exception 'An invoice and its payments are never deleted. Void it, or undo the payment.' using errcode = 'P0001'; end if;
  if tg_table_name = 'invoice' then
    if old.status = 'void' and (to_jsonb(new) - array['lead_id', 'partner_id', 'created_by']) is distinct from (to_jsonb(old) - array['lead_id', 'partner_id', 'created_by']) then raise exception 'A void invoice does not change.' using errcode = 'P0001'; end if;
    if old.number is not null and new.number is distinct from old.number then raise exception 'The number of an invoice does not change.' using errcode = 'P0001'; end if;
  elsif tg_table_name = 'invoice_version' then
    if old.issued_at is not null and (tg_op = 'DELETE' or (to_jsonb(new) - array['saved_by', 'issued_by']) is distinct from (to_jsonb(old) - array['saved_by', 'issued_by'])) then raise exception 'A sent invoice does not change. Save a new version.' using errcode = 'P0001'; end if;
  elsif tg_table_name = 'invoice_line' then
    if exists (select 1 from app.invoice_version v where v.issued_at is not null and v.id in (case when tg_op <> 'INSERT' then old.version_id end, case when tg_op <> 'DELETE' then new.version_id end)) then raise exception 'A sent invoice does not change. Save a new version.' using errcode = 'P0001'; end if;
  elsif old.undone_at is not null and (to_jsonb(new) - array['recorded_by', 'undone_by']) is distinct from (to_jsonb(old) - array['recorded_by', 'undone_by'])
    or (to_jsonb(new) - array['recorded_by', 'undone_at', 'undone_by', 'undone_why']) is distinct from (to_jsonb(old) - array['recorded_by', 'undone_at', 'undone_by', 'undone_why']) then
    raise exception 'A payment does not change. Undo it and record the right one.' using errcode = 'P0001';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
create trigger invoice_guard before update or delete on app.invoice for each row execute function app.invoice_guard();
create trigger invoice_version_guard before update or delete on app.invoice_version for each row execute function app.invoice_guard();
create trigger invoice_line_guard before insert or update or delete on app.invoice_line for each row execute function app.invoice_guard();
create trigger invoice_payment_guard before update or delete on app.invoice_payment for each row execute function app.invoice_guard();
create trigger invoice_keep before truncate on app.invoice for each statement execute function app.invoice_guard();
create trigger invoice_version_keep before truncate on app.invoice_version for each statement execute function app.invoice_guard();
create trigger invoice_line_keep before truncate on app.invoice_line for each statement execute function app.invoice_guard();
create trigger invoice_payment_keep before truncate on app.invoice_payment for each statement execute function app.invoice_guard();

-- ---------------------------------------------------------------- reading
create function app.invoice_no(i app.invoice) returns text language sql immutable set search_path = app, pg_temp as $$ select case when i.number is null then 'Draft' else 'INV-' || i.number end $$;
create function app.invoice_paid(p_id uuid) returns integer language sql stable security definer set search_path = app, pg_temp as $$ select coalesce(sum(amount_cents), 0)::integer from app.invoice_payment where invoice_id = p_id and undone_at is null $$;
/* Finance and an Admin see every invoice. Sales see those tied to a lead they hold, and change nothing. */
create function app.invoice_sees(p_lead uuid) returns boolean language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(app.role_now() in ('admin', 'finance') or (app.role_now() = 'sales' and exists (select 1 from app.lead l where l.id = p_lead and l.owner_id = app.staff_now())), false) $$;
create function app.invoice_state(p_status text, p_total integer, p_paid integer) returns text language sql immutable set search_path = app, pg_temp as $$
  select case when p_status <> 'sent' then p_status when p_paid >= p_total then 'paid' when p_paid > 0 then 'partly_paid' else 'sent' end $$;
create function app.invoice_get_row(p_id text, p_lock boolean default false) returns app.invoice language plpgsql security definer set search_path = app, pg_temp as $$
declare i app.invoice;
begin
  if coalesce(p_id, '') ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then
    if p_lock then select * into i from app.invoice where id = p_id::uuid for update; else select * into i from app.invoice where id = p_id::uuid; end if;
  end if;
  if i.id is null or not app.invoice_sees(i.lead_id) then raise exception 'That invoice was not found.' using errcode = 'P0001'; end if;
  return i;
end $$;
/* One version as paper: the staff page, the page of the person who pays and the PDF all read this. No id and no staff name in it. */
create function app.invoice_doc(i app.invoice, v app.invoice_version) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('number', app.invoice_no(i), 'version', v.version, 'state', app.invoice_state(i.status, v.total_cents, app.invoice_paid(i.id)), 'replaced', i.version is not null and v.version < i.version, 'sent', v.issued_at is not null,
    'late', i.status = 'sent' and v.version = i.version and v.due_on < app.today_toronto() and app.invoice_paid(i.id) < v.total_cents, 'issued_on', v.issued_on, 'due_on', v.due_on,
    'from', jsonb_build_object('name', coalesce(v.from_name, nullif(app.setting_text('invoice_from_name', ''), ''), app.setting_text('site_name', '')), 'address', coalesce(v.from_address, app.setting_text('company_address', '')), 'hst_number', coalesce(v.hst_number, nullif(app.setting_text('invoice_hst_number', ''), ''))),
    'to', jsonb_build_object('name', v.to_name, 'company', v.to_company, 'email', v.to_email, 'address', v.to_address), 'notes', v.notes, 'hst_bps', v.hst_bps,
    'lines', (select coalesce(jsonb_agg(jsonb_build_object('description', l.description, 'quantity', l.quantity, 'unit_cents', l.unit_cents, 'hst', l.hst, 'amount_cents', l.amount_cents) order by l.n), '[]') from app.invoice_line l where l.version_id = v.id),
    'subtotal_cents', v.subtotal_cents, 'hst_cents', v.hst_cents, 'total_cents', v.total_cents, 'paid_cents', app.invoice_paid(i.id), 'owed_cents', case when i.status = 'void' then 0 else greatest(v.total_cents - app.invoice_paid(i.id), 0) end,
    'payments', (select coalesce(jsonb_agg(jsonb_build_object('on', y.received_on, 'method', y.method, 'amount_cents', y.amount_cents) order by y.received_on, y.recorded_at), '[]') from app.invoice_payment y where y.invoice_id = i.id and y.undone_at is null),
    'pay', jsonb_build_object('etransfer', nullif(btrim(app.setting_text('invoice_etransfer_email', '')), ''), 'bank', nullif(btrim(app.setting_text('invoice_bank_text', '')), ''))) $$;

create function app.invoices_list(p jsonb) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  with f as (select '%' || replace(replace(replace(lower(btrim(left(coalesce(p ->> 'q', ''), 60))), '\', '\\'), '%', '\%'), '_', '\_') || '%' as q, coalesce(p ->> 'view', 'all') as view),
  r as (select i.*, v.to_name, v.to_company, v.to_email, v.due_on, v.issued_on, v.total_cents, y.paid, app.invoice_state(i.status, v.total_cents, y.paid) as state, i.status = 'sent' and v.due_on < app.today_toronto() and y.paid < v.total_cents as late,
      i.version is not null and exists (select 1 from app.invoice_version w where w.invoice_id = i.id and w.issued_at is null) as changing
    from app.invoice i join app.invoice_version v on v.invoice_id = i.id and v.version = coalesce(i.version, 1) cross join lateral (select app.invoice_paid(i.id) as paid) y
    where app.invoice_sees(i.lead_id) and (nullif(p ->> 'lead', '') is null or i.lead_id::text = p ->> 'lead'))
  select jsonb_build_object('may_write', app.role_now() in ('admin', 'finance'),
    'totals', (select jsonb_build_object('owed_cents', coalesce(sum(total_cents - paid) filter (where status = 'sent'), 0), 'open', count(*) filter (where status = 'sent' and paid < total_cents), 'late_cents', coalesce(sum(total_cents - paid) filter (where late), 0), 'late', count(*) filter (where late),
      'drafts', count(*) filter (where status = 'draft'), 'paid_30d_cents', (select coalesce(sum(y.amount_cents), 0) from app.invoice_payment y where y.invoice_id in (select id from r) and y.undone_at is null and y.received_on > app.today_toronto() - 30)) from r),
    'rows', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'number', case when x.number is null then 'Draft' else 'INV-' || x.number end, 'state', x.state, 'late', x.late, 'changing', x.changing, 'who', coalesce(x.to_company, x.to_name), 'person', case when x.to_company is not null then x.to_name end,
        'issued_on', x.issued_on, 'due_on', x.due_on, 'total_cents', x.total_cents, 'paid_cents', x.paid, 'owed_cents', case when x.status = 'sent' then x.total_cents - x.paid else 0 end, 'created_at', x.created_at) order by x.created_at desc), '[]')
      from (select r.* from r, f where (f.q = '%%' or lower(concat_ws(' ', 'inv-' || r.number, r.to_name, r.to_company, r.to_email)) like f.q)
        and case f.view when 'open' then r.state in ('sent', 'partly_paid') when 'late' then r.late when 'draft' then r.status = 'draft' when 'paid' then r.state = 'paid' when 'void' then r.status = 'void' else true end
        order by r.created_at desc limit 500) x)) $$;

create function app.invoice_get(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare i app.invoice := app.invoice_get_row(p ->> 'id'); v app.invoice_version; d app.invoice_version; v_write boolean := app.role_now() in ('admin', 'finance');
begin
  select * into d from app.invoice_version where invoice_id = i.id and issued_at is null;
  select * into v from app.invoice_version where invoice_id = i.id and version = coalesce(nullif(p ->> 'version', '')::integer, i.version, 1) and (issued_at is not null or i.version is null);
  if v.id is null then raise exception 'That version was not found.' using errcode = 'P0001'; end if;
  return jsonb_build_object('id', i.id, 'may_write', v_write, 'status', i.status, 'doc', app.invoice_doc(i, v), 'link', case when i.version is not null then '/invoice/' || i.token end,
    'draft', case when d.id is not null and v_write then app.invoice_doc(i, d) || jsonb_build_object('items', (select coalesce(jsonb_agg(l.item_id order by l.n), '[]') from app.invoice_line l where l.version_id = d.id)) end,
    'items', (select coalesce(jsonb_agg(l.item_id order by l.n), '[]') from app.invoice_line l where l.version_id = v.id),
    'versions', (select coalesce(jsonb_agg(jsonb_build_object('version', w.version, 'issued_on', w.issued_on, 'total_cents', w.total_cents, 'by', (select name from app.staff where id = w.issued_by)) order by w.version desc), '[]') from app.invoice_version w where w.invoice_id = i.id and w.issued_at is not null),
    'payments', (select coalesce(jsonb_agg(jsonb_build_object('id', y.id, 'received_on', y.received_on, 'method', y.method, 'amount_cents', y.amount_cents, 'reference', y.reference, 'by', (select name from app.staff where id = y.recorded_by), 'undone_at', y.undone_at, 'undone_by', (select name from app.staff where id = y.undone_by), 'undone_why', y.undone_why) order by y.recorded_at desc), '[]')
      from app.invoice_payment y where y.invoice_id = i.id),
    'history', (select coalesce(jsonb_agg(jsonb_build_object('at', a.at, 'what', a.detail ->> 'what', 'who', coalesce((select name from app.staff where id::text = a.actor), 'System')) order by a.id desc), '[]') from app.audit_log a where a.subject = i.id::text and a.action like 'invoice.%'),
    'lead', case when i.lead_id is not null then jsonb_build_object('id', i.lead_id, 'name', (select coalesce(nullif(l.company, ''), nullif(l.name, ''), 'A lead') from app.lead l where l.id = i.lead_id)) end, 'partner', (select r.name from app.partner r where r.id = i.partner_id),
    'shop', (select coalesce(jsonb_agg(distinct x.number), '[]') from app.invoice_line l join app.resale_item x on x.id = l.item_id where l.version_id = v.id),
    'sent_to', i.sent_to, 'mailed_at', i.mailed_at, 'reminders', i.reminders_after + i.reminded_before::integer, 'reminded_on', i.reminded_on, 'void_reason', i.void_reason, 'voided_at', i.voided_at,
    'cash', app.setting_bool('invoice_cash_on', false), 'today', app.today_toronto());
end $$;

create function app.invoice_hst_number() returns text language sql stable security definer set search_path = app, pg_temp as $$ select case when btrim(app.setting_text('invoice_hst_number', '')) ~* '^[0-9]{9} ?RT ?[0-9]{4}$' then upper(btrim(app.setting_text('invoice_hst_number', ''))) end $$;
/* Is this device on another invoice that counts? One sale is invoiced once. */
create function app.invoice_item_taken(p_item uuid, p_but uuid) returns boolean language sql stable security definer set search_path = app, pg_temp as $$
  select exists (select 1 from app.invoice_line l join app.invoice_version v on v.id = l.version_id join app.invoice i on i.id = v.invoice_id where l.item_id = p_item and i.status <> 'void' and i.id is distinct from p_but and v.version >= coalesce(i.version, 1)) $$;

/* Who an invoice may be for, by name and email: a buyer, a business or another contact among the leads, and the partners. No phone number. */
create function app.invoice_people() returns table (kind text, id uuid, name text, company text, email text, at timestamptz) language sql stable security definer set search_path = app, pg_temp as $$
  select 'lead', l.id, nullif(btrim(l.name), ''), nullif(btrim(l.company), ''), lower(btrim(l.email)), l.created_at from app.lead l where l.kind in ('buy', 'bulk', 'partner', 'contact') and l.status <> 'spam' and l.merged_into is null and coalesce(nullif(btrim(l.name), ''), nullif(btrim(l.company), '')) is not null
  union all select 'partner', r.id, null, r.name, lower(btrim(r.contact_email)), r.created_at from app.partner r where r.active $$;
/* What the form needs: who may be picked, devices sold in the shop that are on no invoice, and the rules of Settings. */
create function app.invoice_form(p jsonb) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  with f as (select '%' || replace(replace(replace(lower(btrim(left(coalesce(p ->> 'q', ''), 60))), '\', '\\'), '%', '\%'), '_', '\_') || '%' as q)
  select jsonb_build_object('hst_bps', app.setting_num('ledger_hst_bps', 1300), 'hst_on', app.setting_bool('invoice_hst_on', true), 'hst_ready', app.invoice_hst_number() is not null, 'due_days', app.setting_num('invoice_due_days', 14),
    'pay_ready', btrim(app.setting_text('invoice_etransfer_email', '') || app.setting_text('invoice_bank_text', '')) <> '', 'cash', app.setting_bool('invoice_cash_on', false),
    'pick', (select to_jsonb(x) - 'at' from app.invoice_people() x where x.id::text = p ->> 'party' limit 1),
    'people', (select coalesce(jsonb_agg(to_jsonb(x) - 'at' order by x.at desc), '[]') from (select y.* from app.invoice_people() y, f where lower(concat_ws(' ', y.name, y.company, y.email)) like f.q order by y.at desc limit case when p ? 'q' then 8 else 40 end) x),
    'items', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'number', x.number, 'title', concat_ws(', ', x.title, x.storage), 'price_cents', x.price_cents) order by x.sold_at desc), '[]')
      from (select * from app.resale_item t where t.status = 'sold' and not app.invoice_item_taken(t.id, nullif(p ->> 'id', '')::uuid) order by t.sold_at desc limit 100) x)) $$;

-- ---------------------------------------------------------------- writing
create function app.invoice_said(i app.invoice, p_what text, p_detail jsonb default '{}', p_kind text default 'changed') returns void language sql security definer set search_path = app, pg_temp as $$
  insert into app.audit_log (actor, action, subject, detail) values (coalesce(app.staff_now()::text, 'system'), 'invoice.' || p_kind, i.id::text, p_detail || jsonb_build_object('what', p_what, 'number', app.invoice_no(i)));
  insert into app.activity (kind, summary, url, actor) select 'invoice', left(app.invoice_no(i) || ': ' || p_what, 300), '/staff/invoices/' || i.id, coalesce(app.staff_now()::text, 'system') where i.number is not null;
  select app.live_bump(array['invoices']) $$;
create function app.invoice_write_ok() returns void language plpgsql stable set search_path = app, pg_temp as $$
begin if coalesce(app.role_now(), '') not in ('admin', 'finance') then raise exception 'Only Finance and an Admin write invoices.' using errcode = '42501'; end if; end $$;
create function app.invoice_total(p_version uuid) returns void language sql security definer set search_path = app, pg_temp as $$
  update app.invoice_version v set subtotal_cents = t.sub, hst_bps = app.setting_num('ledger_hst_bps', 1300)::integer, hst_cents = round(t.taxed * app.setting_num('ledger_hst_bps', 1300) / 10000), total_cents = t.sub + round(t.taxed * app.setting_num('ledger_hst_bps', 1300) / 10000)
    from (select coalesce(sum(amount_cents), 0) as sub, coalesce(sum(amount_cents) filter (where hst), 0) as taxed from app.invoice_line where version_id = p_version) t where v.id = p_version $$;

/* A draft made or changed. On a sent invoice this makes the next version, which waits until it is sent: the one the buyer has stays as it is.
   A field that is not given keeps its value. lines: [{description, quantity, unit_cents, hst, item_id}] */
create function app.invoice_save(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare i app.invoice; v app.invoice_version; l jsonb; n integer := 0; v_q numeric; v_u numeric; v_item app.resale_item; v_words text; v_made text := md5((p - 'id')::text); v_due date; w record; v_hst boolean; v_bps numeric := app.setting_num('ledger_hst_bps', 1300);
begin
  perform app.invoice_write_ok();
  v_due := nullif(btrim(p ->> 'due_on'), '')::date;
  -- party: a lead or a partner by its id. It fills in what was not typed
  if nullif(p ->> 'party', '') is not null then
    select * into w from app.invoice_people() x where x.id::text = p ->> 'party';
    if w.id is null then raise exception 'That person was not found.' using errcode = 'P0001'; end if;
    p := p - 'party' || jsonb_build_object(w.kind || '_id', w.id);
    if coalesce(nullif(btrim(p ->> 'to_name'), ''), nullif(btrim(p ->> 'to_company'), '')) is null then p := p || jsonb_build_object('to_name', w.name, 'to_company', w.company); end if;
    if nullif(btrim(p ->> 'to_email'), '') is null then p := p || jsonb_build_object('to_email', w.email); end if;
  end if;
  if nullif(p ->> 'id', '') is null then
    -- two presses of one button: one invoice
    perform pg_advisory_xact_lock(hashtextextended('invoice_new:' || app.staff_now(), 0));
    select * into i from app.invoice where created_by = app.staff_now() and made_of = v_made and created_at > now() - interval '1 minute' limit 1;
    if i.id is not null then return jsonb_build_object('ok', true, 'id', i.id, 'repeat', true); end if;
    insert into app.invoice (created_by, made_of) values (app.staff_now(), v_made) returning * into i;
    insert into app.invoice_version (invoice_id, version, hst_bps) values (i.id, 1, app.setting_num('ledger_hst_bps', 1300)::integer) returning * into v;
  else
    i := app.invoice_get_row(p ->> 'id', true);
    if i.status = 'void' then raise exception 'This invoice is void. Make a new one.' using errcode = 'P0001'; end if;
    select * into v from app.invoice_version where invoice_id = i.id and issued_at is null;
    if v.id is null then
      insert into app.invoice_version (invoice_id, version, to_name, to_company, to_email, to_address, due_on, notes, hst_bps)
        select invoice_id, version + 1, to_name, to_company, to_email, to_address, due_on, notes, hst_bps from app.invoice_version where invoice_id = i.id and version = i.version returning * into v;
      insert into app.invoice_line (version_id, n, description, quantity, unit_cents, hst, amount_cents, item_id)
        select v.id, x.n, x.description, x.quantity, x.unit_cents, x.hst, x.amount_cents, x.item_id from app.invoice_line x join app.invoice_version o on o.id = x.version_id where o.invoice_id = i.id and o.version = i.version;
    end if;
  end if;
  update app.invoice_version set
    to_name = case when p ? 'to_name' then nullif(left(btrim(p ->> 'to_name'), 120), '') else to_name end, to_company = case when p ? 'to_company' then nullif(left(btrim(p ->> 'to_company'), 120), '') else to_company end,
    to_email = case when p ? 'to_email' then nullif(lower(btrim(p ->> 'to_email')), '') else to_email end, to_address = case when p ? 'to_address' then nullif(left(btrim(p ->> 'to_address'), 300), '') else to_address end,
    due_on = case when p ? 'due_on' then v_due else due_on end, notes = case when p ? 'notes' then nullif(left(btrim(p ->> 'notes'), 2000), '') else notes end, saved_by = app.staff_now(), saved_at = now() where id = v.id returning * into v;
  if coalesce(v.to_name, v.to_company) is null then raise exception 'Write who the invoice is for: a name or a company.' using errcode = 'P0001'; end if;
  if p ? 'lead_id' or p ? 'partner_id' then
    if nullif(p ->> 'lead_id', '') is not null and not exists (select 1 from app.lead where id::text = p ->> 'lead_id') then raise exception 'That lead was not found.' using errcode = 'P0001'; end if;
    if nullif(p ->> 'partner_id', '') is not null and not exists (select 1 from app.partner where id::text = p ->> 'partner_id') then raise exception 'That partner was not found.' using errcode = 'P0001'; end if;
    update app.invoice set lead_id = nullif(p ->> 'lead_id', '')::uuid, partner_id = nullif(p ->> 'partner_id', '')::uuid where id = i.id;
  end if;
  if p ? 'lines' then
    if jsonb_typeof(p -> 'lines') <> 'array' or jsonb_array_length(p -> 'lines') > 50 then raise exception 'An invoice has at most 50 lines.' using errcode = 'P0001'; end if;
    delete from app.invoice_line where version_id = v.id;
    for l in select * from jsonb_array_elements(p -> 'lines') loop
      n := n + 1; v_item := null;
      if nullif(l ->> 'item_id', '') is not null then
        select * into v_item from app.resale_item where id::text = l ->> 'item_id' for update;
        if v_item.status is distinct from 'sold' then raise exception 'Line %: mark the device as sold in the shop first.', n using errcode = 'P0001'; end if;
        if app.invoice_item_taken(v_item.id, i.id) or exists (select 1 from app.invoice_line where version_id = v.id and item_id = v_item.id) then raise exception 'Line %: % is already on an invoice.', n, v_item.number using errcode = 'P0001'; end if;
      end if;
      v_words := nullif(left(btrim(l ->> 'description'), 300), ''); v_q := round(coalesce(nullif(btrim(l ->> 'quantity'), '')::numeric, 1), 2); v_u := nullif(btrim(l ->> 'unit_cents'), '')::numeric; v_hst := coalesce((l ->> 'hst')::boolean, app.setting_bool('invoice_hst_on', true));
      -- a shop device brings its name and its price; that price includes the HST
      if v_item.id is not null then v_words := coalesce(v_words, left(concat_ws(', ', v_item.title, v_item.storage) || ' (' || v_item.number || ')', 300)); v_u := coalesce(v_u, round(v_item.price_cents * 10000 / (10000 + case when v_hst then v_bps else 0 end))); end if;
      if v_words is null then raise exception 'Line %: say what it is for.', n using errcode = 'P0001'; end if;
      if v_u is null or v_u = 0 then raise exception 'Line %: type the price.', n using errcode = 'P0001'; end if;
      if v_q <= 0 or v_q > 100000 or abs(v_u) > 100000000 or abs(v_q * v_u) > 100000000 then raise exception 'Line %: the quantity or the price is too large or is zero.', n using errcode = 'P0001'; end if;
      insert into app.invoice_line (version_id, n, description, quantity, unit_cents, hst, amount_cents, item_id) values (v.id, n, v_words, v_q, v_u, v_hst, round(v_q * v_u), v_item.id);
    end loop;
    perform app.invoice_total(v.id);
  end if;
  update app.invoice set updated_at = now() where id = i.id returning * into i;
  perform app.invoice_said(i, case when i.number is null then 'draft saved' else 'version ' || v.version || ' saved, not sent yet' end, '{}', 'saved');
  return jsonb_build_object('ok', true, 'id', i.id);
exception
  when invalid_datetime_format or datetime_field_overflow then raise exception 'Write the due date as 2027-01-31.' using errcode = 'P0001';
  when invalid_text_representation or numeric_value_out_of_range then raise exception 'Write amounts as numbers, like 12.50.' using errcode = 'P0001';
  when check_violation then raise exception 'Check the email address and the amounts.' using errcode = 'P0001';
end $$;
/* One line added to, or taken off, what is not sent yet: the phone app writes an invoice line by line. */
create function app.invoice_line_set(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare i app.invoice; v_lines jsonb; v_drop integer := nullif(p ->> 'drop', '')::integer;
begin
  perform app.invoice_write_ok();
  i := app.invoice_get_row(p ->> 'id', true);
  select coalesce(jsonb_agg(jsonb_build_object('description', l.description, 'quantity', l.quantity, 'unit_cents', l.unit_cents, 'hst', l.hst, 'item_id', l.item_id) order by l.n) filter (where l.n is distinct from v_drop), '[]') into v_lines
    from app.invoice_line l where l.version_id = (select id from app.invoice_version where invoice_id = i.id order by version desc limit 1);
  return app.invoice_save(jsonb_build_object('id', i.id, 'lines', v_lines || case when v_drop is null then jsonb_build_array(p - 'id') else '[]'::jsonb end));
end $$;
/* The change of a sent invoice is dropped: what the buyer has stays. */
create function app.invoice_change_drop(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare i app.invoice; v integer;
begin
  perform app.invoice_write_ok();
  i := app.invoice_get_row(p ->> 'id', true);
  if i.status <> 'sent' then raise exception 'Only a change of a sent invoice can be dropped. Void a draft instead.' using errcode = 'P0001'; end if;
  delete from app.invoice_version where invoice_id = i.id and issued_at is null returning version into v;
  if v is null then raise exception 'There is no change to drop.' using errcode = 'P0001'; end if;
  perform app.invoice_said(i, 'version ' || v || ' dropped before it was sent', '{}', 'saved');
  return jsonb_build_object('ok', true);
end $$;

create function app.invoice_mail(i app.invoice, p_code text, p_vars jsonb, p_key text) returns uuid language sql security definer set search_path = app, pg_temp as $$
  select app.notify(p_code, i.sent_to, jsonb_build_object('first_name', app.first_name(v.to_name), 'invoice_number', app.invoice_no(i), 'invoice_token', i.token, 'from_name', v.from_name, 'total', app.money_exact(v.total_cents), 'owed', app.money_exact(greatest(v.total_cents - app.invoice_paid(i.id), 0)),
      'due_on', to_char(v.due_on, 'FMMonth FMDD, YYYY'), 'etransfer', btrim(app.setting_text('invoice_etransfer_email', ''))) || p_vars, p_key)
    from app.invoice_version v where v.invoice_id = i.id and v.version = i.version and i.sent_to is not null $$;

/* The draft, or the next version, goes out. by: email (default) or hand (Finance gives the PDF or the link). The same press twice sends once. */
create function app.invoice_send(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare i app.invoice; v app.invoice_version; v_first boolean; v_bad text; v_mail boolean := coalesce(p ->> 'by', 'email') <> 'hand';
begin
  perform app.invoice_write_ok();
  i := app.invoice_get_row(p ->> 'id', true);
  if i.status = 'void' then raise exception 'This invoice is void.' using errcode = 'P0001'; end if;
  select * into v from app.invoice_version where invoice_id = i.id and issued_at is null for update;
  if v.id is null then return jsonb_build_object('ok', true, 'repeat', true, 'number', app.invoice_no(i)); end if;
  v_first := i.version is null;
  perform app.invoice_total(v.id);
  select * into v from app.invoice_version where id = v.id;
  if not exists (select 1 from app.invoice_line where version_id = v.id) then raise exception 'Add a line first: what it is for, and the price.' using errcode = 'P0001'; end if;
  if v.total_cents <= 0 then raise exception 'The total must be more than zero.' using errcode = 'P0001'; end if;
  if v.hst_cents <> 0 and app.invoice_hst_number() is null then raise exception 'This invoice charges HST, and our GST/HST number is not in Settings yet. An Admin adds it under Settings, Invoices (like 123456789 RT0001), or take HST off the lines.' using errcode = 'P0001'; end if;
  if v.due_on < app.today_toronto() and v_first then raise exception 'The due date is in the past.' using errcode = 'P0001'; end if;
  if v_mail and v.to_email is null then raise exception 'Add the email address, or choose to hand it over yourself.' using errcode = 'P0001'; end if;
  if v_mail and not app.email_may_send(v.to_email, 'transactional') then raise exception 'Email to this address does not arrive. Use another address, or hand it over yourself.' using errcode = 'P0001'; end if;
  if v.total_cents < app.invoice_paid(i.id) then raise exception 'The new total is less than the % that was paid. Undo a payment first.', app.money_exact(app.invoice_paid(i.id)) using errcode = 'P0001'; end if;
  perform 1 from app.resale_item where id in (select item_id from app.invoice_line where version_id = v.id) order by id for update;
  select string_agg(x.number, ', ') into v_bad from app.invoice_line l join app.resale_item x on x.id = l.item_id where l.version_id = v.id and (x.status <> 'sold' or app.invoice_item_taken(x.id, i.id));
  if v_bad is not null then raise exception '% is already on another invoice.', v_bad using errcode = 'P0001'; end if;
  update app.invoice_version set issued_at = now(), issued_on = app.today_toronto(), issued_by = app.staff_now(), due_on = coalesce(due_on, app.today_toronto() + least(greatest(app.setting_num('invoice_due_days', 14), 0), 120)::integer),
    from_name = coalesce(nullif(btrim(app.setting_text('invoice_from_name', '')), ''), app.setting_text('site_name', 'BuyBack Program')), from_address = nullif(btrim(app.setting_text('company_address', '')), ''), hst_number = case when v.hst_cents <> 0 then app.invoice_hst_number() end
    where id = v.id returning * into v;
  -- no gaps: the number is given here, one sender at a time, and an invoice is never deleted
  if v_first then perform pg_advisory_xact_lock(hashtextextended('app.invoice.number', 0)); end if;
  -- another address: the link the earlier address has stops working, and mail still waiting for it does not leave
  if i.sent_to <> v.to_email then
    update app.notification_outbox set status = 'suppressed', last_error = 'the invoice went to another address' where status = 'queued' and claimed_at is null and code in ('invoice_sent', 'invoice_reminder') and vars ->> 'invoice_token' = i.token;
    update app.invoice set token = default where id = i.id;
  end if;
  update app.invoice set status = 'sent', version = v.version, number = coalesce(number, (select coalesce(max(number), 1000) + 1 from app.invoice)), sent_to = case when v_mail then v.to_email end, mailed_at = case when v_mail then now() end,
    reminded_before = false, reminders_after = 0, reminded_on = null, updated_at = now() where id = i.id returning * into i;
  if not v_first then update app.todo set done_at = now() where source = 'invoice:' || i.id and done_at is null and (v.due_on >= app.today_toronto() or v.total_cents <= app.invoice_paid(i.id)); end if;
  perform app.invoice_mail(i, 'invoice_sent', jsonb_build_object('changed', not v_first, 'version', v.version::text), 'invoice:' || i.id || ':' || v.version);
  perform app.invoice_said(i, case when v_first then 'sent, ' else 'version ' || v.version || ' sent, ' end || app.money_exact(v.total_cents) || case when v_mail then '' else ' (handed over, no email)' end, jsonb_build_object('version', v.version, 'total_cents', v.total_cents), 'sent');
  return jsonb_build_object('ok', true, 'number', app.invoice_no(i));
end $$;
/* The same email again, to the same address or a better one. */
create function app.invoice_resend(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare i app.invoice; v_to text := nullif(lower(btrim(p ->> 'to')), '');
begin
  perform app.invoice_write_ok();
  i := app.invoice_get_row(p ->> 'id', true);
  if i.status <> 'sent' then raise exception 'Only a sent invoice can go out again.' using errcode = 'P0001'; end if;
  v_to := coalesce(v_to, i.sent_to, (select to_email from app.invoice_version where invoice_id = i.id and version = i.version));
  if v_to is null or v_to !~ '^[^@[:space:]<>"]+@[^@[:space:]<>"]+\.[^@[:space:]<>"]+$' then raise exception 'Type the email address.' using errcode = 'P0001'; end if;
  if not app.email_may_send(v_to, 'transactional') then raise exception 'Email to this address does not arrive. Use another address.' using errcode = 'P0001'; end if;
  if i.sent_to = v_to and i.mailed_at > now() - interval '10 minutes' then raise exception 'It went out a few minutes ago. Give it ten minutes to arrive.' using errcode = 'P0001'; end if;
  -- another address: the link the earlier address has stops working, and mail still waiting for it does not leave
  if i.sent_to <> v_to then
    update app.notification_outbox set status = 'suppressed', last_error = 'the invoice went to another address' where status = 'queued' and claimed_at is null and code in ('invoice_sent', 'invoice_reminder') and vars ->> 'invoice_token' = i.token;
    update app.invoice set token = default where id = i.id;
  end if;
  update app.invoice set sent_to = v_to, mailed_at = now(), updated_at = now() where id = i.id returning * into i;
  perform app.invoice_mail(i, 'invoice_sent', jsonb_build_object('changed', false, 'version', i.version::text), 'invoice-again:' || i.token || ':' || extract(epoch from clock_timestamp())::bigint);
  perform app.invoice_said(i, 'emailed again', '{}', 'sent');
  return jsonb_build_object('ok', true);
end $$;

create function app.invoice_pay(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare i app.invoice; v app.invoice_version; y app.invoice_payment; v_cents integer; v_on date; v_ref text := nullif(left(btrim(p ->> 'reference'), 120), ''); v_left integer; v_how text := p ->> 'method';
begin
  perform app.invoice_write_ok();
  i := app.invoice_get_row(p ->> 'id', true);
  if i.status <> 'sent' then raise exception 'Record a payment on an invoice that was sent.' using errcode = 'P0001'; end if;
  v_cents := nullif(p ->> 'amount_cents', '')::integer; v_on := coalesce(nullif(btrim(p ->> 'received_on'), '')::date, app.today_toronto());
  if coalesce(v_cents, 0) <= 0 then raise exception 'Type the amount that arrived.' using errcode = 'P0001'; end if;
  if coalesce(v_how, '') not in ('etransfer', 'bank', 'cash') then raise exception 'Choose how it was paid.' using errcode = 'P0001'; end if;
  if v_how = 'cash' and not app.setting_bool('invoice_cash_on', false) then raise exception 'Cash on invoices is off. An Admin turns it on under Settings, Invoices.' using errcode = 'P0001'; end if;
  if v_on > app.today_toronto() then raise exception 'The day it arrived cannot be in the future.' using errcode = 'P0001'; end if;
  -- two presses of one button: one payment
  select * into y from app.invoice_payment where invoice_id = i.id and undone_at is null and method = v_how and amount_cents = v_cents and received_on = v_on and reference is not distinct from v_ref and recorded_at > now() - interval '1 minute';
  if y.id is not null then return jsonb_build_object('ok', true, 'repeat', true, 'id', y.id); end if;
  select * into v from app.invoice_version where invoice_id = i.id and version = i.version;
  v_left := v.total_cents - app.invoice_paid(i.id);
  if v_left <= 0 then raise exception 'This invoice is paid already.' using errcode = 'P0001'; end if;
  if v_cents > v_left then raise exception 'That is more than the % still owed.', app.money_exact(v_left) using errcode = 'P0001'; end if;
  insert into app.invoice_payment (invoice_id, method, amount_cents, received_on, reference, recorded_by) values (i.id, v_how, v_cents, v_on, v_ref, app.staff_now()) returning * into y;
  update app.invoice set updated_at = now() where id = i.id;
  if v_cents = v_left then update app.todo set done_at = now() where source = 'invoice:' || i.id and done_at is null; end if;
  perform app.invoice_mail(i, 'invoice_receipt', jsonb_build_object('amount', app.money_exact(v_cents), 'paid_on', to_char(v_on, 'FMMonth FMDD, YYYY'), 'is_paid', v_cents = v_left), 'invoice-receipt:' || y.id);
  perform app.invoice_said(i, app.money_exact(v_cents) || ' received' || case when v_cents = v_left then ', paid in full' else ', ' || app.money_exact(v_left - v_cents) || ' still owed' end, jsonb_build_object('payment', y.id, 'amount_cents', v_cents, 'method', v_how), 'paid');
  return jsonb_build_object('ok', true, 'id', y.id);
exception when invalid_datetime_format or datetime_field_overflow then raise exception 'Write the day as 2027-01-31.' using errcode = 'P0001';
  when invalid_text_representation or numeric_value_out_of_range then raise exception 'Write the amount as a number, like 12.50.' using errcode = 'P0001';
end $$;
create function app.invoice_pay_undo(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare i app.invoice; y app.invoice_payment; v_why text := nullif(left(btrim(p ->> 'why'), 300), '');
begin
  perform app.invoice_write_ok();
  i := app.invoice_get_row(p ->> 'id', true);
  select * into y from app.invoice_payment where invoice_id = i.id and id::text = p ->> 'payment' for update;
  if y.id is null then raise exception 'That payment was not found.' using errcode = 'P0001'; end if;
  if y.undone_at is not null then return jsonb_build_object('ok', true, 'repeat', true); end if;
  if coalesce(length(v_why), 0) < 3 then raise exception 'Say why you undo it.' using errcode = 'P0001'; end if;
  update app.invoice_payment set undone_at = now(), undone_by = app.staff_now(), undone_why = v_why where id = y.id;
  update app.notification_outbox set status = 'suppressed', last_error = 'the payment was undone' where dedupe_key = 'invoice-receipt:' || y.id and status = 'queued' and claimed_at is null;
  update app.invoice set updated_at = now() where id = i.id;
  perform app.invoice_said(i, 'payment of ' || app.money_exact(y.amount_cents) || ' undone: ' || v_why, jsonb_build_object('payment', y.id, 'amount_cents', y.amount_cents), 'undone');
  return jsonb_build_object('ok', true);
end $$;
create function app.invoice_void(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare i app.invoice; v_why text := nullif(left(btrim(p ->> 'why'), 300), '');
begin
  perform app.invoice_write_ok();
  i := app.invoice_get_row(p ->> 'id', true);
  if i.status = 'void' then return jsonb_build_object('ok', true, 'repeat', true); end if;
  if coalesce(length(v_why), 0) < 3 then raise exception 'Say why you void it.' using errcode = 'P0001'; end if;
  if app.invoice_paid(i.id) > 0 then raise exception 'Money was received on it. Undo the payments first.' using errcode = 'P0001'; end if;
  delete from app.invoice_version where invoice_id = i.id and issued_at is null and i.version is not null;
  update app.notification_outbox set status = 'suppressed', last_error = 'the invoice was cancelled' where status = 'queued' and claimed_at is null and code in ('invoice_sent', 'invoice_reminder') and vars ->> 'invoice_token' = i.token;
  -- nobody who never got it is told that it is cancelled
  if i.sent_to is not null and exists (select 1 from app.notification_outbox where code = 'invoice_sent' and vars ->> 'invoice_token' = i.token and status <> 'suppressed') then
    perform app.invoice_mail(i, 'invoice_cancelled', '{}', 'invoice-void:' || i.id);
  end if;
  update app.invoice set status = 'void', voided_at = now(), void_reason = v_why, updated_at = now() where id = i.id returning * into i;
  update app.todo set done_at = now() where source = 'invoice:' || i.id and done_at is null;
  perform app.invoice_said(i, 'void: ' || v_why, '{}', 'void');
  return jsonb_build_object('ok', true);
end $$;

-- ---------------------------------------------------------------- the page of the person who pays: by its link only
create function app.invoice_page(p_token text) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select app.invoice_doc(i, v) from app.invoice i join app.invoice_version v on v.invoice_id = i.id and v.version = i.version where length(p_token) = 64 and i.token = p_token $$;

-- ---------------------------------------------------------------- once a day: reminders, and a To do when one is late
create function app.invoices_tick() returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare r record; i app.invoice; v_today date := app.today_toronto(); n_mail integer := 0; n_todo integer := 0; v_before integer := app.setting_num('invoice_remind_before_days', 3)::integer; v_after integer := app.setting_num('invoice_remind_after_days', 7)::integer; v_max integer := app.setting_num('invoice_remind_max', 3)::integer;
begin
  for r in select x.id, v.due_on, v.issued_on, v.total_cents, coalesce(v.to_company, v.to_name) as who from app.invoice x join app.invoice_version v on v.invoice_id = x.id and v.version = x.version where x.status = 'sent' and v.total_cents > app.invoice_paid(x.id) order by v.due_on limit 2000 loop
    select * into i from app.invoice where id = r.id and status = 'sent' for update skip locked;
    continue when i.id is null or r.total_cents <= app.invoice_paid(r.id);
    if v_before > 0 and not i.reminded_before and v_today between r.due_on - v_before and r.due_on - 1 and r.issued_on < r.due_on - v_before then
      update app.invoice set reminded_before = true, reminded_on = v_today where id = i.id;
      if app.invoice_mail(i, 'invoice_reminder', jsonb_build_object('late', false), 'invoice-before:' || i.id || ':' || i.version) is not null then n_mail := n_mail + 1; end if;
    elsif v_after > 0 and i.reminders_after < v_max and v_today >= greatest(r.due_on, r.issued_on, case when i.reminders_after > 0 then i.reminded_on end) + v_after then
      update app.invoice set reminders_after = reminders_after + 1, reminded_on = v_today where id = i.id;
      if app.invoice_mail(i, 'invoice_reminder', jsonb_build_object('late', true), 'invoice-after:' || i.id || ':' || i.version || ':' || i.reminders_after + 1) is not null then n_mail := n_mail + 1; end if;
    end if;
    if r.due_on < v_today and not exists (select 1 from app.todo where source = 'invoice:' || i.id and app.ledger_day(created_at) > r.due_on
        and (done_at is null or created_at > coalesce((select max(undone_at) from app.invoice_payment where invoice_id = i.id), '-infinity'))) then
      insert into app.todo (title, detail, priority, source, role, url, due) values (left(app.invoice_no(i) || ' is late: ' || app.money_exact(r.total_cents - app.invoice_paid(i.id)) || ' from ' || r.who, 240), 'It was due ' || to_char(r.due_on, 'FMMonth FMDD') || '. Look if the money arrived, then call them.', 2, 'invoice:' || i.id, 'finance', '/staff/invoices/' || i.id, v_today);
      n_todo := n_todo + 1;
    end if;
  end loop;
  if n_todo > 0 then perform app.live_bump(array['todos']); end if;
  return jsonb_build_object('reminders', n_mail, 'todos', n_todo);
end $$;

-- ---------------------------------------------------------------- the books. A device sold in the shop is booked as sold and paid on the day it is marked sold (0059).
-- An invoice that names it says the money is still to come: its entry takes that amount back out of the bank and only books what is on top,
-- so the income and the HST of the sale count once. Everything else on an invoice is income of its own (4100).
create or replace view app.ledger_parties with (security_invoker = true) as
  select id, coalesce(name, email) as name, email from app.seller
  union all select id, name, email from app.staff
  union all select id, name, contact_email as email from app.partner
  union all select i.id, app.invoice_no(i) || ', ' || coalesce(v.to_company, v.to_name), v.to_email from app.invoice i join app.invoice_version v on v.invoice_id = i.id and v.version = i.version;
revoke all on app.ledger_parties from public, anon, authenticated;
select pg_temp.patch_fn('app.ledger_party(uuid)'::regprocedure, $o$(select name from app.partner where id = p_id))$o$, $n$(select name from app.partner where id = p_id), (select app.invoice_no(i) from app.invoice i where i.id = p_id))$n$);

/* The shop part of a version: what the sales it names already put in the books. */
create function app.invoice_shop_part(p_version uuid) returns table (gross bigint, hst bigint) language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(sum(t.debit_cents - t.credit_cents) filter (where t.account_code = '1010'), 0)::bigint, coalesce(sum(t.credit_cents - t.debit_cents) filter (where t.account_code = '2100'), 0)::bigint
    from app.invoice_line l join app.journal j on j.source_key = 'shop:' || l.item_id join app.journal_line t on t.journal_id = j.id where l.version_id = p_version $$;
create function app.invoice_post(p_what integer, p_key text, p_id uuid) returns void language plpgsql security definer set search_path = app, pg_temp as $$
declare i app.invoice; v app.invoice_version; y app.invoice_payment; s record; v_shop bigint;
begin
  if p_what in (13, 14) then
    select * into v from app.invoice_version where id = p_id; select * into i from app.invoice where id = v.invoice_id;
    if p_what = 13 then
      perform app.ledger_reverse('invoice:' || v.id, p_key, 'invoice_back', app.ledger_day(now()), app.invoice_no(i) || case when i.status = 'void' then ' is void' else ', version ' || v.version || ' was replaced' end);
    else
      select * into s from app.invoice_shop_part(v.id);
      select coalesce(sum(amount_cents), 0) into v_shop from app.invoice_line where version_id = v.id and item_id is not null;
      perform app.ledger_post(p_key, 'invoice', v.issued_on, app.invoice_no(i), 'Invoice ' || app.invoice_no(i) || case when v.version > 1 then ', version ' || v.version else '' end || ' to ' || coalesce(v.to_company, v.to_name), jsonb_build_array(
        jsonb_build_object('a', '1100', 'party', i.id, 'cents', v.total_cents), jsonb_build_object('a', '1010', 'cents', -s.gross), jsonb_build_object('a', '2100', 'cents', -(v.hst_cents - s.hst)),
        jsonb_build_object('a', '4000', 'cents', -(v_shop - (s.gross - s.hst))), jsonb_build_object('a', '4100', 'cents', -(v.subtotal_cents - v_shop))));
    end if;
  else
    select * into y from app.invoice_payment where id = p_id; select * into i from app.invoice where id = y.invoice_id;
    if p_what = 16 then perform app.ledger_reverse('invoice_paid:' || y.id, p_key, 'invoice_unpaid', app.ledger_day(y.undone_at), 'Payment on ' || app.invoice_no(i) || ' undone');
    else perform app.ledger_post(p_key, 'invoice_paid', y.received_on, app.invoice_no(i), 'Payment on ' || app.invoice_no(i) || ' (' || y.method || ')', jsonb_build_array(jsonb_build_object('a', app.ledger_cash(y.method), 'cents', y.amount_cents), jsonb_build_object('a', '1100', 'party', i.id, 'cents', -y.amount_cents))); end if;
  end if;
end $$;
select pg_temp.patch_fn('app.ledger_sweep(jsonb)'::regprocedure, $o$    order by 2 limit v_lim$o$, $n$    -- 0177: what an invoice says now, what it said before, and the money received on it
    union all select 'invoice_back:' || v.id, 13, v.id::text from app.invoice_version v join app.invoice i on i.id = v.invoice_id where v.issued_at is not null and (i.status = 'void' or v.version < i.version) and exists (select 1 from app.journal j where j.source_key = 'invoice:' || v.id)
      and not exists (select 1 from app.journal j where j.source_key = 'invoice_back:' || v.id)
    union all select 'invoice:' || v.id, 14, v.id::text from app.invoice_version v join app.invoice i on i.id = v.invoice_id and i.version = v.version where i.status = 'sent' and not exists (select 1 from app.journal j where j.source_key = 'invoice:' || v.id)
      and not exists (select 1 from app.invoice_line l where l.version_id = v.id and l.item_id is not null and not exists (select 1 from app.journal j where j.source_key = 'shop:' || l.item_id))
    union all select 'invoice_paid:' || y.id, 15, y.id::text from app.invoice_payment y where y.undone_at is null and not exists (select 1 from app.journal j where j.source_key = 'invoice_paid:' || y.id)
    union all select 'invoice_unpaid:' || y.id, 16, y.id::text from app.invoice_payment y where y.undone_at is not null and exists (select 1 from app.journal j where j.source_key = 'invoice_paid:' || y.id) and not exists (select 1 from app.journal j where j.source_key = 'invoice_unpaid:' || y.id)
    order by 2 limit v_lim$n$);
select pg_temp.patch_fn('app.ledger_sweep(jsonb)'::regprocedure, $o$        else perform app.ledger_post(r.k, 'expense'$o$, $n$        when 13, 14, 15, 16 then perform app.invoice_post(r.o, r.k, r.i::uuid);
        else perform app.ledger_post(r.k, 'expense'$n$);

-- the company statement is the cash of a month. A shop sale is in it on the day it is sold, so of a payment only the part that is not such a sale is added.
create function app.invoice_own_part(p_invoice uuid, p_cents bigint) returns bigint language sql stable security definer set search_path = app, pg_temp as $$
  select round(p_cents * greatest(1 - coalesce(sum(l.amount_cents + case when l.hst then round(l.amount_cents * v.hst_bps / 10000.0) else 0 end) filter (where l.item_id is not null), 0) / v.total_cents, 0))::bigint
    from app.invoice i join app.invoice_version v on v.invoice_id = i.id and v.version = i.version join app.invoice_line l on l.version_id = v.id where i.id = p_invoice group by v.id $$;
select pg_temp.patch_fn('app.statement_lines(date)'::regprocedure, $o$where status = 'sold' and sold_at <@ w.r$o$, $n$where status = 'sold' and sold_at <@ w.r
    union all select jsonb_build_object('gl', '4100', 'label', 'Invoices paid, without shop sales', 'side', 'in', 'cents', sum(y.c), 'count', count(*))
      from (select app.invoice_own_part(y.invoice_id, y.amount_cents) c from app.invoice_payment y, w where y.undone_at is null and y.received_on >= w.f and y.received_on < w.t) y where y.c > 0 having count(*) > 0$n$);
-- the tax records of a connected assistant: an invoice with the HST that is on top of its shop sales
-- from the books, by the day each entry counts: a new version or a void moves what is new and leaves a filed quarter as it was
select pg_temp.patch_fn('app.cx_tax(jsonb)'::regprocedure, $o$    'totals', jsonb_build_object($o$, $n$    'invoices', coalesce((select jsonb_agg(jsonb_build_object('number', x.number, 'what', x.memo, 'on', x.posted_on, 'total_cents', x.total, 'hst_on_top_of_shop_sales_cents', x.hst) order by x.id desc) from app.invoice_tax(v_from, v_to) x), '[]'),
    'totals', jsonb_build_object($n$);
select pg_temp.patch_fn('app.cx_tax(jsonb)'::regprocedure, $o$where status = 'sold' and (sold_at at time zone 'America/Toronto')::date between v_from and v_to)),$o$, $n$where status = 'sold' and (sold_at at time zone 'America/Toronto')::date between v_from and v_to)
        + (select coalesce(sum(x.hst), 0)::bigint from app.invoice_tax(v_from, v_to) x)),$n$);
create function app.invoice_tax(p_from date, p_to date) returns table (id bigint, number text, memo text, posted_on date, total bigint, hst bigint) language sql stable security definer set search_path = app, pg_temp as $$
  select j.id, j.ref, j.memo, j.posted_on, coalesce(sum(t.debit_cents - t.credit_cents) filter (where t.account_code = '1100'), 0)::bigint, coalesce(sum(t.credit_cents - t.debit_cents) filter (where t.account_code = '2100'), 0)::bigint
    from app.journal j join app.journal_line t on t.journal_id = j.id where j.kind in ('invoice', 'invoice_back') and j.posted_on between p_from and p_to group by j.id $$;

-- ---------------------------------------------------------------- around it: search, links in the activity list, two leads that become one
select pg_temp.patch_fn('app.desk_search(jsonb)'::regprocedure, $o$  if v_money then
$o$, $n$  if v_money or v_role = 'sales' then
    v_out := v_out || coalesce((select jsonb_agg(jsonb_build_object('kind', 'invoice', 'title', x ->> 'number' || ', ' || (x ->> 'who'), 'detail', app.money_exact((x ->> 'total_cents')::integer), 'status', replace(x ->> 'state', '_', ' '), 'url', '/staff/invoices/' || (x ->> 'id')))
      from (select x from jsonb_array_elements(app.invoices_list(jsonb_build_object('q', v_q)) -> 'rows') x limit 5) s), '[]'::jsonb);
  end if;
  if v_money then
$n$);
select pg_temp.patch_fn('app.link_opens(text)'::regprocedure, $o$))::uuid), true)$o$, $n$))::uuid), true)
    and (coalesce(p_url, '') !~ '^/staff/invoices/' or app.invoice_sees((select i.lead_id from app.invoice i where i.id = substring(p_url from '^/staff/invoices/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})')::uuid)))$n$);
select pg_temp.patch_fn('app.lead_merge(jsonb)'::regprocedure, $o$  perform app.sign_doc_party_moved('business', d.id, k.id);$o$, $n$  perform app.sign_doc_party_moved('business', d.id, k.id);
  update app.invoice set lead_id = k.id where lead_id = d.id;$n$);

insert into app.door_route (route, fn, roles, refusal) values
  ('staff_read:invoices', 'app.invoices_list', array['finance', 'sales'], 'Invoices are for Finance, Sales and administrators.'),
  ('staff_read:invoice', 'app.invoice_get', array['finance', 'sales'], 'Invoices are for Finance, Sales and administrators.'),
  ('staff_read:invoice_form', 'app.invoice_form', array['finance'], 'Only Finance and an Admin write invoices.'),
  ('staff_do:invoice_save', 'app.invoice_save', array['finance'], 'Only Finance and an Admin write invoices.'),
  ('staff_do:invoice_line_set', 'app.invoice_line_set', array['finance'], 'Only Finance and an Admin write invoices.'),
  ('staff_do:invoice_change_drop', 'app.invoice_change_drop', array['finance'], 'Only Finance and an Admin write invoices.'),
  ('staff_do:invoice_send', 'app.invoice_send', array['finance'], 'Only Finance and an Admin write invoices.'),
  ('staff_do:invoice_resend', 'app.invoice_resend', array['finance'], 'Only Finance and an Admin write invoices.'),
  ('staff_do:invoice_pay', 'app.invoice_pay', array['finance'], 'Only Finance and an Admin record payments.'),
  ('staff_do:invoice_pay_undo', 'app.invoice_pay_undo', array['finance'], 'Only Finance and an Admin record payments.'),
  ('staff_do:invoice_void', 'app.invoice_void', array['finance'], 'Only Finance and an Admin write invoices.');

do $$ declare f regprocedure; t text; begin
  foreach t in array array['invoice', 'invoice_version', 'invoice_line', 'invoice_payment'] loop
    execute format('alter table app.%I enable row level security', t);
    execute format('revoke all on app.%I from public, anon, authenticated, service_role', t);
  end loop;
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'app'::regnamespace and (p.proname like 'invoice\_%' or p.proname like 'invoices\_%') loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
  end loop;
end $$;
grant execute on function app.invoice_page(text), app.invoices_tick() to service_role;

update app.schema_marker set version = 177, applied_at = now();
