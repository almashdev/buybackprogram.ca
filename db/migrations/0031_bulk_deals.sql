-- Release 3, part 1: bulk business deals. A business enquiry becomes a bulk deal (a sale of kind 'bulk'). Sales paste
-- or upload the company's device list; each line is matched to the price table and priced with the bulk adjustment,
-- and a line that cannot be matched is flagged until it is fixed or removed. The company gets one offer for the lot,
-- its signer accepts the bulk sale agreement on screen, Intake count and inspect every device (a device that is not in
-- the shipment is marked missing), and after the payout the company gets one statement listing every device, its
-- final price and any change, with the data-wipe record for each device.

create or replace function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

insert into app.setting (key, value, label, grp, is_public) values
  ('bulk_adjust_pct', '0', 'Bulk price change on the table price, in percent (0 pays the table price; 3 pays 3% more a device; -3 pays 3% less)', 'bulk', false),
  ('bulk_offer_valid_days', '14', 'Days a bulk offer is held', 'bulk', false),
  ('bulk_lines_max', '500', 'Most lines one device list may have', 'bulk', false);

-- The device list of a bulk deal, as the company sent it, line by line. Lines become devices when the offer is sent.
create table app.bulk_line (
  id          uuid primary key default gen_random_uuid(),
  sale_id     uuid not null references app.sale (id) on delete cascade,
  n           integer not null check (n between 1 and 5000),
  raw         text not null check (length(raw) <= 300),
  model_id    uuid references app.device_model (id) on delete set null,
  model_name  text,
  storage     text check (storage is null or storage ~ '^[0-9]{2,4}(GB|TB)$'),
  condition   text references app.condition_grade (id),
  quantity    integer not null default 1 check (quantity between 1 and 2000),
  imei        text check (imei ~ '^[0-9]{15}$'),
  table_cents integer check (table_cents > 0),
  unit_cents  integer check (unit_cents > 0 and unit_cents <= 1000000),
  by_hand     boolean not null default false,
  problem     text,
  created_at  timestamptz not null default now(),
  unique (sale_id, n)
);
create index bulk_line_model on app.bulk_line (model_id);
create index bulk_line_condition on app.bulk_line (condition);
alter table app.bulk_line enable row level security;
revoke all on app.bulk_line from public, anon, authenticated;

alter table app.sale_device add column missing boolean not null default false;
alter table app.agreement add column signer_title text check (signer_title is null or length(signer_title) between 2 and 80);

-- One name for a device list cell: '128 gb' and '128GB' are the same storage; 'like new', 'mint' and 'Like-new' the same grade.
create function app.bulk_storage(p text) returns text language sql immutable set search_path = app as $$
  select nullif(upper(regexp_replace(coalesce(p, ''), '[^0-9A-Za-z]', '', 'g')), '') $$;
create function app.bulk_condition(p text) returns text language sql stable set search_path = app as $$
  select coalesce((select id from app.condition_grade where id = lower(trim(p)) or lower(label) = lower(trim(p))),
    case when lower(p) ~ '(like|as) ?-?new|mint|excellent|flawless' then 'like-new' when lower(p) ~ 'good|light' then 'good'
      when lower(p) ~ 'fair|used|worn|scratch' then 'fair' when lower(p) ~ 'broken|crack|damage|faulty|dead' then 'broken' end) $$;
create function app.bulk_model(p text) returns uuid language sql stable security definer set search_path = app as $$
  select m.id from app.device_model m
  where m.active and (m.slug = lower(trim(p)) or regexp_replace(lower(m.name), '[^a-z0-9]', '', 'g') = regexp_replace(lower(p), '[^a-z0-9]', '', 'g')
    or exists (select 1 from unnest(m.synonyms) s where regexp_replace(lower(s), '[^a-z0-9]', '', 'g') = regexp_replace(lower(p), '[^a-z0-9]', '', 'g')))
  order by m.sort limit 1 $$;
-- The bulk price of one device: the table price changed by the bulk setting, to the dollar.
create function app.bulk_unit(p_table integer) returns integer language sql stable set search_path = app as $$
  select case when p_table is null then null else greatest(round(p_table * (1 + app.setting_num('bulk_adjust_pct', 0) / 100.0) / 100.0)::integer * 100, 100) end $$;

-- A business enquiry becomes a bulk deal (once). The company, contact and the device count they gave come along.
create function app.bulk_deal_create(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
declare l app.lead; v_id uuid; v_company text;
begin
  select * into l from app.lead where id = (p ->> 'lead_id')::uuid for update;
  if l.id is null then raise exception 'That lead was not found.' using errcode = 'P0001'; end if;
  if l.kind <> 'bulk' then raise exception 'Only a business enquiry becomes a bulk deal. Make a normal offer for this request.' using errcode = 'P0001'; end if;
  if exists (select 1 from app.sale where lead_id = l.id) then raise exception 'This enquiry already has its bulk deal.' using errcode = 'P0001'; end if;
  if nullif(trim(l.email), '') is null then raise exception 'Add the company contact''s email address first.' using errcode = 'P0001'; end if;
  v_company := coalesce(nullif(trim(l.company), ''), nullif(trim(p ->> 'company'), ''));
  if v_company is null then raise exception 'The company name is required.' using errcode = 'P0001'; end if;
  insert into app.sale (code, lead_id, kind, title, quantity, offer_cents, route, contact, owner_id, created_by)
  values (app.sale_code(), l.id, 'bulk', left(v_company, 80) || ': device list to come', 1, 0, 'pickup',
    jsonb_strip_nulls(jsonb_build_object('name', l.name, 'email', l.email, 'phone', l.phone, 'company', left(v_company, 120), 'count_band', l.device ->> 'device_count', 'types', l.device ->> 'device_types')),
    coalesce(l.owner_id, app.staff_now()), app.staff_now())
  returning id into v_id;
  update app.lead set owner_id = coalesce(owner_id, app.staff_now()), claimed_at = coalesce(claimed_at, now()), status = case when status = 'new' then 'contacted' else status end,
    next_step = 'Get the device list and send the bulk offer', updated_at = now() where id = l.id;
  perform app.emit('sale.bulk_created', 'sale', v_id::text, '{}'::jsonb, 'Bulk deal started: ' || v_company, '/staff/sales/' || v_id);
  perform app.live_bump(array['sales', 'leads']);
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;

-- Read and price one line. Columns: model, storage, condition, quantity (blank is 1), IMEI (optional, one device).
create function app.bulk_line_price(b app.bulk_line) returns app.bulk_line
language plpgsql stable security definer set search_path = app as $$
declare m app.device_model;
begin
  select * into m from app.device_model where id = b.model_id;
  b.problem := case
    when m.id is null then 'Model not in the price table'
    when b.storage is null then 'Storage size missing'
    when b.condition is null then 'Condition not recognised (use Like new, Good, Fair or Broken)'
    when b.imei is not null and b.quantity > 1 then 'One IMEI is one device: put each IMEI on its own line' end;
  b.model_name := coalesce(m.name, b.model_name);
  b.table_cents := case when b.problem is null then (select price_cents from app.price_current(m.id, b.storage, b.condition)) end;
  if not b.by_hand then b.unit_cents := app.bulk_unit(b.table_cents); end if;
  if b.problem is null and b.unit_cents is null then b.problem := 'No current price for this model, storage and condition'; end if;
  return b;
end $$;

create function app.bulk_lines_import(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
declare s app.sale; v_line text; v_cells text[]; v_n integer := 0; b app.bulk_line; v_imei text; v_qty text;
begin
  select * into s from app.sale where id = (p ->> 'id')::uuid for update;
  if s.id is null or s.kind <> 'bulk' then raise exception 'That bulk deal was not found.' using errcode = 'P0001'; end if;
  if s.status not in ('requested', 'expired', 'declined') then raise exception 'The offer for this list is out. Withdraw it before changing the list.' using errcode = 'P0001'; end if;
  if nullif(trim(p ->> 'text'), '') is null then raise exception 'Paste the device list first: one line per model, storage and condition.' using errcode = 'P0001'; end if;
  if coalesce((p ->> 'replace')::boolean, true) then delete from app.bulk_line where sale_id = s.id; else v_n := coalesce((select max(n) from app.bulk_line where sale_id = s.id), 0); end if;
  foreach v_line in array regexp_split_to_array(replace(p ->> 'text', E'\r', ''), E'\n') loop
    continue when trim(v_line) = '';
    v_cells := regexp_split_to_array(trim(v_line), '\s*[\t,;]\s*');
    continue when v_n = 0 and lower(v_cells[1]) ~ '^(model|device)';
    v_n := v_n + 1;
    if v_n > app.setting_num('bulk_lines_max', 500) then raise exception 'The list is longer than % lines. Put several devices of the same model on one line with a quantity.', app.setting_num('bulk_lines_max', 500)::integer using errcode = 'P0001'; end if;
    v_qty := nullif(trim(v_cells[4]), '');
    v_imei := nullif(regexp_replace(coalesce(v_cells[5], ''), '[^0-9]', '', 'g'), '');
    b := null;
    b.id := gen_random_uuid(); b.sale_id := s.id; b.n := v_n; b.raw := left(trim(v_line), 300);
    b.model_id := app.bulk_model(v_cells[1]); b.model_name := left(trim(v_cells[1]), 80);
    b.storage := case when app.bulk_storage(v_cells[2]) ~ '^[0-9]{2,4}(GB|TB)$' then app.bulk_storage(v_cells[2]) end;
    b.condition := app.bulk_condition(v_cells[3]);
    b.quantity := case when v_qty ~ '^[0-9]{1,4}$' and v_qty::integer between 1 and 2000 then v_qty::integer else 1 end;
    b.imei := case when v_imei ~ '^[0-9]{15}$' then v_imei end; b.by_hand := false; b.created_at := now();
    b := app.bulk_line_price(b);
    if v_qty is not null and v_qty !~ '^[0-9]{1,4}$' then b.problem := coalesce(b.problem, 'Quantity is not a number'); end if;
    if v_imei is not null and v_imei !~ '^[0-9]{15}$' then b.problem := coalesce(b.problem, 'The IMEI must have 15 digits'); end if;
    insert into app.bulk_line select b.*;
  end loop;
  if v_n = 0 then raise exception 'No device lines were found in what you pasted.' using errcode = 'P0001'; end if;
  perform app.live_bump(array['sales']);
  return (select jsonb_build_object('ok', true, 'lines', count(*), 'devices', sum(quantity), 'flagged', count(*) filter (where problem is not null)) from app.bulk_line where sale_id = s.id);
end $$;

-- Fix a flagged line (model, storage, condition, quantity) or price it by hand. A hand price above the table price
-- plus the allowed margin, or on a line with no table price, is for an Admin (the same rule as a single offer).
create function app.bulk_line_set(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
declare b app.bulk_line; s app.sale; v_hand integer := (p ->> 'unit_cents')::integer;
begin
  select * into b from app.bulk_line where id = (p ->> 'id')::uuid for update;
  select * into s from app.sale where id = b.sale_id;
  if b.id is null then raise exception 'That line was not found.' using errcode = 'P0001'; end if;
  if s.status not in ('requested', 'expired', 'declined') then raise exception 'The offer for this list is out. Withdraw it before changing the list.' using errcode = 'P0001'; end if;
  if coalesce((p ->> 'remove')::boolean, false) then
    delete from app.bulk_line where id = b.id;
    perform app.live_bump(array['sales']);
    return jsonb_build_object('ok', true, 'removed', true);
  end if;
  if nullif(p ->> 'model', '') is not null then b.model_id := coalesce(app.bulk_model(p ->> 'model'), b.model_id); end if;
  if nullif(p ->> 'storage', '') is not null then b.storage := case when app.bulk_storage(p ->> 'storage') ~ '^[0-9]{2,4}(GB|TB)$' then app.bulk_storage(p ->> 'storage') end; end if;
  if nullif(p ->> 'condition', '') is not null then b.condition := app.bulk_condition(p ->> 'condition'); end if;
  if (p ->> 'quantity') ~ '^[0-9]{1,4}$' then b.quantity := least(greatest((p ->> 'quantity')::integer, 1), 2000); end if;
  b.by_hand := v_hand is not null;
  if v_hand is not null then
    if v_hand <= 0 or v_hand > 1000000 then raise exception 'The price must be above zero and at most $10,000 a device.' using errcode = 'P0001'; end if;
    b.unit_cents := v_hand;
  end if;
  b := app.bulk_line_price(b);
  if v_hand is not null and app.role_now() <> 'admin' and v_hand > coalesce(b.table_cents, 0) * (1 + app.setting_num('offer_adjust_max_pct', 10) / 100.0) then
    raise exception 'That is above the price table by more than the allowed margin, or the line has no table price. Ask an Admin to price it.' using errcode = 'P0001';
  end if;
  if v_hand is not null and b.problem = 'No current price for this model, storage and condition' then b.problem := null; end if;
  update app.bulk_line set model_id = b.model_id, model_name = b.model_name, storage = b.storage, condition = b.condition, quantity = b.quantity,
    table_cents = b.table_cents, unit_cents = b.unit_cents, by_hand = b.by_hand, problem = b.problem where id = b.id;
  perform app.live_bump(array['sales']);
  return jsonb_build_object('ok', true, 'problem', b.problem);
end $$;

-- Send the one offer for the lot (also reopens an expired or declined one). Every line must be priced; the lines
-- become one device row each, the total is the offer.
create function app.bulk_offer_send(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
declare s app.sale; v_count integer; v_total integer; v_flagged integer; b app.bulk_line; i integer; v_k integer := 0;
begin
  select * into s from app.sale where id = (p ->> 'id')::uuid for update;
  if s.id is null or s.kind <> 'bulk' then raise exception 'That bulk deal was not found.' using errcode = 'P0001'; end if;
  if s.status not in ('requested', 'expired', 'declined') then raise exception 'This offer has already been sent.' using errcode = 'P0001'; end if;
  if app.sale_email(s) is null then raise exception 'The company contact has no email address. Add one first.' using errcode = 'P0001'; end if;
  select count(*) filter (where problem is not null or unit_cents is null), coalesce(sum(quantity), 0), coalesce(sum(quantity * unit_cents), 0) into v_flagged, v_count, v_total from app.bulk_line where sale_id = s.id;
  if v_count = 0 then raise exception 'Add the device list first.' using errcode = 'P0001'; end if;
  if v_flagged > 0 then raise exception '% lines of the list are flagged. Fix or remove them first.', v_flagged using errcode = 'P0001'; end if;
  if v_count < app.setting_num('bulk_min_devices', 10) then raise exception 'A bulk deal is for % devices or more. Make a normal offer for fewer.', app.setting_num('bulk_min_devices', 10)::integer using errcode = 'P0001'; end if;
  delete from app.sale_device where sale_id = s.id;
  for b in select * from app.bulk_line where sale_id = s.id order by n loop
    for i in 1..b.quantity loop
      v_k := v_k + 1;
      insert into app.sale_device (sale_id, n, model_id, model_name, storage, quoted_condition, unit_cents, imei)
      values (s.id, v_k, b.model_id, b.model_name, b.storage, b.condition, b.unit_cents, b.imei);
    end loop;
  end loop;
  update app.sale set status = 'offered', offered_at = now(), expires_at = now() + make_interval(days => greatest(app.setting_num('bulk_offer_valid_days', 14)::integer, 1)), reminded_at = null,
    quantity = v_count, offer_cents = v_total, title = left(coalesce(contact ->> 'company', 'Business'), 80) || ': ' || v_count || ' devices',
    route = case when v_count >= app.setting_num('bulk_pickup_min_devices', 25) then 'pickup' else 'mail' end where id = s.id returning * into s;
  update app.lead set status = 'quoted', next_step = 'Bulk offer sent: follow up before it expires', first_reply_at = coalesce(first_reply_at, now()), last_contact_at = now(), updated_at = now() where id = s.lead_id and status not in ('won');
  update app.todo set done_at = now() where source = 'lead_unanswered:' || s.lead_id and done_at is null;
  perform app.notify('bulk_offer_ready', app.sale_email(s), app.sale_vars(s) || jsonb_build_object('company_name', s.contact ->> 'company', 'device_count', v_count::text,
    'route_label', case s.route when 'pickup' then 'Free courier pickup from your office' else 'Prepaid shipping labels' end), 'bulk-offer:' || s.id || ':' || s.expires_at::date);
  perform app.emit('sale.offered', 'sale', s.id::text, jsonb_build_object('cents', s.offer_cents, 'devices', v_count), 'Bulk offer sent: ' || s.title, '/staff/sales/' || s.id);
  perform app.live_bump(array['sales', 'leads', 'todos']);
  return jsonb_build_object('ok', true, 'devices', v_count, 'offer_cents', v_total);
end $$;

-- The statement for a bulk deal: every device, what was offered, what is paid and why it changed, the wipe record.
create function app.bulk_statement(p_sale uuid) returns jsonb
language sql stable security definer set search_path = app as $$
  select jsonb_build_object('code', s.code, 'company', s.contact ->> 'company', 'signer', a.signer_name, 'signer_title', a.signer_title, 'accepted_at', s.accepted_at, 'received_at', s.received_at, 'inspected_at', s.inspected_at,
    'paid_at', s.paid_at, 'status', s.status,
    'devices', coalesce((select jsonb_agg(jsonb_build_object('n', d.n, 'model', d.model_name, 'storage', d.storage, 'quoted', g.label, 'graded', g2.label, 'missing', d.missing,
        'id_tail', right(coalesce(d.imei, d.serial), 4), 'wiped', d.wiped, 'offered_cents', d.unit_cents, 'final_cents', coalesce(d.final_unit_cents, case when d.missing then 0 end),
        'change_cents', coalesce(d.final_unit_cents, case when d.missing then 0 end) - d.unit_cents, 'note', case when d.missing then 'Not in the shipment' else d.grade_note end) order by d.n)
      from app.sale_device d join app.condition_grade g on g.id = d.quoted_condition left join app.condition_grade g2 on g2.id = d.graded_condition where d.sale_id = s.id), '[]'),
    'offered_cents', s.offer_cents, 'final_cents', coalesce(s.final_cents, s.offer_cents),
    'missing', (select count(*) from app.sale_device where sale_id = s.id and missing), 'lowered', (select count(*) from app.sale_device where sale_id = s.id and not missing and final_unit_cents < unit_cents),
    'not_bought', (select count(*) from app.sale_device where sale_id = s.id and not missing and final_unit_cents = 0),
    'wiped', (select count(*) from app.sale_device where sale_id = s.id and wiped),
    'paid_cents', (select coalesce(sum(amount_cents), 0) from app.payout where sale_id = s.id and status = 'sent'),
    'payout_ref', (select right(reference, 6) from app.payout where sale_id = s.id and kind = 'payout' and status = 'sent' order by sent_at desc limit 1))
  from app.sale s left join app.agreement a on a.sale_id = s.id where s.id = p_sale and s.kind = 'bulk' $$;

-- The list as staff see it: lines, totals, and whether the offer can go.
create function app.bulk_get(p jsonb) returns jsonb
language sql stable security definer set search_path = app as $$
  select jsonb_build_object('lines', coalesce((select jsonb_agg(jsonb_build_object('id', b.id, 'n', b.n, 'raw', b.raw, 'model', b.model_name, 'model_found', b.model_id is not null, 'storage', b.storage,
      'condition', b.condition, 'quantity', b.quantity, 'imei', b.imei, 'table_cents', b.table_cents, 'unit_cents', b.unit_cents, 'by_hand', b.by_hand, 'problem', b.problem) order by (b.problem is null), b.n) from app.bulk_line b where b.sale_id = s.id), '[]'),
    'devices', coalesce((select sum(quantity) from app.bulk_line where sale_id = s.id), 0), 'total_cents', coalesce((select sum(quantity * unit_cents) from app.bulk_line where sale_id = s.id), 0),
    'flagged', (select count(*) from app.bulk_line where sale_id = s.id and problem is not null), 'min_devices', app.setting_num('bulk_min_devices', 10),
    'pickup_min', app.setting_num('bulk_pickup_min_devices', 25), 'adjust_pct', app.setting_num('bulk_adjust_pct', 0), 'company', s.contact ->> 'company',
    'statement', case when s.status in ('inspected', 'final_offer_sent', 'final_offer_accepted', 'paid_out', 'closed') then app.bulk_statement(s.id) end)
  from app.sale s where s.id = (p ->> 'id')::uuid and s.kind = 'bulk' $$;

-- Intake: a device on the list that is not in the shipment. It is paid nothing and named on the statement.
create function app.intake_missing(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
declare d app.sale_device; s app.sale; v_missing boolean := coalesce((p ->> 'missing')::boolean, true);
begin
  select * into d from app.sale_device where id = (p ->> 'device_id')::uuid for update;
  if d.id is null then raise exception 'That device was not found.' using errcode = 'P0001'; end if;
  select * into s from app.sale where id = d.sale_id;
  if s.status not in ('received', 'inspected') then raise exception 'Receive the shipment first, then count it.' using errcode = 'P0001'; end if;
  if s.kind <> 'bulk' and v_missing then raise exception 'Only a device on a bulk list can be marked missing. Use a return for a single device.' using errcode = 'P0001'; end if;
  update app.sale_device set missing = v_missing, final_unit_cents = case when v_missing then 0 end, graded_at = case when v_missing then now() end,
    graded_by = case when v_missing then app.staff_now() end, grade_note = case when v_missing then 'Not in the shipment' end where id = d.id;
  perform app.live_bump(array['sales', 'intake']);
  return jsonb_build_object('ok', true);
end $$;

revoke all on function app.bulk_storage(text), app.bulk_condition(text), app.bulk_model(text), app.bulk_unit(integer), app.bulk_deal_create(jsonb), app.bulk_line_price(app.bulk_line),
  app.bulk_lines_import(jsonb), app.bulk_line_set(jsonb), app.bulk_offer_send(jsonb), app.bulk_get(jsonb), app.bulk_statement(uuid), app.intake_missing(jsonb) from public, anon, authenticated;

-- A grade on a bulk device prices from the table with the same bulk change; a missing device is not graded again.
select pg_temp.patch_fn('app.intake_grade(jsonb)'::regprocedure,
  $o$select least(d.unit_cents, dp.price_cents) into v_final$o$,
  $n$if d.missing then raise exception 'This device is marked missing. Clear that first if it has turned up.' using errcode = 'P0001'; end if;
  select least(d.unit_cents, case when s.kind = 'bulk' then app.bulk_unit(dp.price_cents) else dp.price_cents end) into v_final$n$);

-- The offer button on the sale page sends a bulk offer through the bulk path.
select pg_temp.patch_fn('app.offer_send(jsonb)'::regprocedure,
  $o$  if s.id is null then raise exception 'That sale was not found.' using errcode = 'P0001'; end if;$o$,
  $n$  if s.id is null then raise exception 'That sale was not found.' using errcode = 'P0001'; end if;
  if s.kind = 'bulk' then return app.bulk_offer_send(p); end if;$n$);

-- The bulk sale agreement: names the company and the signer; its device list is grouped (12 x iPhone 13 ...).
create or replace function app.bill_of_sale_text(s app.sale, p_name text, p_address text, p_method text) returns text
language sql stable security definer set search_path = app as $$
  select replace(replace(replace(replace(replace(replace(replace(replace(replace(btrim(t.body_md, E' \n\r\t'),
    '{{sale_code}}', s.code), '{{date}}', to_char(now() at time zone 'America/Toronto', 'FMMonth FMDD, YYYY')), '{{seller_name}}', p_name), '{{seller_address}}', p_address),
    '{{devices}}', case when s.kind = 'bulk' then (select string_agg(x.k || ' x ' || x.model_name || coalesce(' ' || x.storage, '') || ' (' || x.label || ')', '; ' order by x.k desc, x.model_name)
        from (select count(*) k, d.model_name, d.storage, g.label from app.sale_device d join app.condition_grade g on g.id = d.quoted_condition where d.sale_id = s.id group by d.model_name, d.storage, g.label) x)
      else (select string_agg(d.model_name || coalesce(' ' || d.storage, '') || ' (' || g.label || ')', '; ' order by d.n) from app.sale_device d join app.condition_grade g on g.id = d.quoted_condition where d.sale_id = s.id) end),
    '{{company}}', coalesce(s.contact ->> 'company', '')), '{{device_count}}', (select count(*)::text from app.sale_device where sale_id = s.id)),
    '{{offer_price}}', app.money(s.offer_cents)), '{{payout_method}}', p_method)
  from (select body_md from app.legal_text where code = case s.kind when 'bulk' then 'bulk_agreement' else 'bill_of_sale' end order by (status = 'approved') desc, version desc limit 1) t $$;

insert into app.legal_text (code, version, title, body_md) values ('bulk_agreement', 1, 'Bulk sale agreement', $md$
BULK SALE AGREEMENT

Sale {{sale_code}}, dated {{date}}.

Seller: {{company}}, {{seller_address}}, signed for the seller by {{seller_name}}.
Buyer: BuyBack Program.

1. What is sold. The seller sells to the buyer {{device_count}} devices: {{devices}}. The device list sent with the offer, line by line, forms part of this agreement.

2. Price. The buyer pays the seller {{offer_price}} in total, by {{payout_method}}, in one payment for the whole list. Each device is priced from the condition the seller described. The buyer counts and inspects every device when the shipment arrives. A device that differs from the list is repriced, and a device that is not in the shipment is not paid for. The buyer then sends one final offer for the whole shipment. The seller may accept it, or decline it and have the devices returned at no cost.

3. The seller declares that:
(a) the seller owns each device, or has the right to sell it, and no device is subject to a loan, lease, financing plan or other claim;
(b) no device is reported lost or stolen;
(c) the seller has removed each device from any account and from any device management or company enrolment, switched off any activation lock, and erased each device, or will do so before the devices are collected;
(d) the information the seller gave about each device is true;
(e) the person signing has the authority to sell these devices for the seller.

4. Ownership of the devices passes to the buyer when the buyer pays the seller.

5. Data. The buyer erases every device it buys and records the erasure for each device on the statement it sends after payment. The seller is responsible for backing up anything it wants to keep before the devices leave its hands.

6. Statement. After payment the buyer sends the seller one statement that lists every device, the price offered, the price paid, the reason for any change and the erasure record.

7. If a declaration in section 3 is untrue for a device, the buyer may cancel the sale of that device, and the seller returns any amount paid for it.

8. This agreement is signed electronically. The signer's typed name and role, the date and time and a fingerprint of this text are recorded with it. The laws of Ontario and of Canada apply.
$md$);

-- Accept and sign: a bulk deal records the agreement as a bulk agreement with the signer's role; pickup gets its own to-do.
select pg_temp.patch_fn('app.sale_accept(uuid, jsonb, text)'::regprocedure,
  $o$  v_email := coalesce(nullif(lower(trim(p ->> 'email')), ''), app.sale_email(s));$o$,
  $n$  if s.kind = 'bulk' and length(coalesce(trim(p ->> 'signer_title'), '')) not between 2 and 80 then raise exception 'Your role at the company is required (for example Office manager or IT lead).' using errcode = 'P0001'; end if;
  v_email := coalesce(nullif(lower(trim(p ->> 'email')), ''), app.sale_email(s));$n$);
select pg_temp.patch_fn('app.sale_accept(uuid, jsonb, text)'::regprocedure,
  $o$  insert into app.agreement (sale_id, template_version, body, sha256, signer_name, signer_email, declarations, signer_ip_key, signer_ua)
  values (s.id, (select version from app.legal_text where code = 'bill_of_sale' order by (status = 'approved') desc, version desc limit 1), v_body, encode(sha256(convert_to(v_body, 'UTF8')), 'hex'),
    v_name, v_email, p -> 'declares', left(p ->> 'ip_key', 64), left(p ->> 'ua', 200));$o$,
  $n$  insert into app.agreement (sale_id, kind, template_version, body, sha256, signer_name, signer_title, signer_email, declarations, signer_ip_key, signer_ua)
  values (s.id, case s.kind when 'bulk' then 'bulk_agreement' else 'bill_of_sale' end,
    (select version from app.legal_text where code = case s.kind when 'bulk' then 'bulk_agreement' else 'bill_of_sale' end order by (status = 'approved') desc, version desc limit 1), v_body, encode(sha256(convert_to(v_body, 'UTF8')), 'hex'),
    v_name, case when s.kind = 'bulk' then left(trim(p ->> 'signer_title'), 80) end, v_email, p -> 'declares', left(p ->> 'ip_key', 64), left(p ->> 'ua', 200));$n$);
select pg_temp.patch_fn('app.sale_accept(uuid, jsonb, text)'::regprocedure,
  $o$values (case s.route when 'dropoff' then 'Book the drop-off for ' else 'Send the prepaid label for ' end || s.code,$o$,
  $n$values (case s.route when 'dropoff' then 'Book the drop-off for ' when 'pickup' then 'Book the courier pickup for ' else 'Send the prepaid label for ' end || s.code,$n$);
select pg_temp.patch_fn('app.sale_accept(uuid, jsonb, text)'::regprocedure,
  $o$  if nullif(p ->> 'route', '') in ('mail', 'dropoff') then update app.sale set route = p ->> 'route' where id = s.id; end if;$o$,
  $n$  if nullif(p ->> 'route', '') in ('mail', 'dropoff') and s.kind <> 'bulk' then update app.sale set route = p ->> 'route' where id = s.id; end if;$n$);

-- After the payout of a bulk deal the company gets its statement as well as the payout notice.
select pg_temp.patch_fn('app.payout_send(jsonb)'::regprocedure,
  $o$    update app.sale set status = 'paid_out', paid_at = now() where id = s.id returning * into s;$o$,
  $n$    update app.sale set status = 'paid_out', paid_at = now() where id = s.id returning * into s;
    if s.kind = 'bulk' then
      perform app.notify('bulk_statement_ready', app.sale_email(s), app.sale_vars(s) || jsonb_build_object('company_name', s.contact ->> 'company', 'amount', app.money(y.amount_cents),
        'device_count', (select count(*) filter (where not missing)::text from app.sale_device where sale_id = s.id),
        'missing_count', (select count(*) filter (where missing)::text from app.sale_device where sale_id = s.id)), 'bulk-statement:' || s.id);
    end if;$n$);

-- The seller's view carries the company, the statement and each device's wipe and missing marks.
select pg_temp.patch_fn('app.sale_view(app.sale)'::regprocedure,
  $o$        'lock_state', d.lock_state) order by d.n)$o$,
  $n$        'lock_state', d.lock_state, 'missing', d.missing, 'wiped', d.wiped) order by d.n)$n$);
select pg_temp.patch_fn('app.sale_view(app.sale)'::regprocedure,
  $o$select jsonb_build_object('id', s.id, 'code', s.code,$o$,
  $n$select jsonb_build_object('company', s.contact ->> 'company', 'statement', case when s.kind = 'bulk' and s.status in ('inspected', 'final_offer_sent', 'final_offer_accepted', 'paid_out', 'closed') then app.bulk_statement(s.id) end,
    'signer_title', (select a.signer_title from app.agreement a where a.sale_id = s.id), 'id', s.id, 'code', s.code,$n$);

-- Staff see whether a device is missing from the shipment.
select pg_temp.patch_fn('app.sale_get(jsonb)'::regprocedure,
  $o$'imei_check', d.imei_check, 'imei_check_note', d.imei_check_note, 'carrier_locked', d.carrier_locked,$o$,
  $n$'imei_check', d.imei_check, 'imei_check_note', d.imei_check_note, 'carrier_locked', d.carrier_locked, 'missing', d.missing,$n$);

-- The business inbox: every business enquiry and bulk deal, newest first, with where it stands.
create function app.business_list(p jsonb) returns jsonb
language sql stable security definer set search_path = app as $$
  select jsonb_build_object('rows', coalesce(jsonb_agg(r order by r ->> 'at' desc), '[]'))
  from (select jsonb_build_object('lead_id', l.id, 'at', l.created_at, 'company', coalesce(l.company, s.contact ->> 'company'), 'name', l.name, 'count_band', l.device ->> 'device_count',
      'types', l.device ->> 'device_types', 'lead_status', l.status, 'owner', (select name from app.staff where id = coalesce(s.owner_id, l.owner_id)),
      'sale_id', s.id, 'sale_code', s.code, 'sale_status', s.status, 'devices', case when s.id is not null and s.status <> 'requested' then s.quantity end,
      'offer_cents', nullif(s.offer_cents, 0), 'final_cents', s.final_cents) r
    from app.lead l left join app.sale s on s.lead_id = l.id
    where l.kind = 'bulk' and (coalesce(p ->> 'view', 'open') = 'all' or l.status not in ('lost', 'spam') and coalesce(s.status, '') not in ('closed', 'cancelled', 'returned'))
    order by l.created_at desc limit 200) x $$;
revoke all on function app.business_list(jsonb) from public, anon, authenticated;

-- The door: bulk deal work and the business inbox are for Sales and Admin; counting a shipment is Intake's.
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure,
  $o$  if (p_name like 'payout%' or p_name like 'identity%')$o$,
  $n$  if (p_name like 'bulk%' or p_name = 'business_list') and v_role not in ('admin', 'sales') then raise exception 'This is for Sales and administrators.' using errcode = '42501'; end if;
  if (p_name like 'payout%' or p_name like 'identity%')$n$);
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure,
  $o$    when 'staff_do:lead_hold' then return app.lead_hold(p);$o$,
  $n$    when 'staff_do:lead_hold' then return app.lead_hold(p);
    when 'staff_read:business_list' then return app.business_list(p);
    when 'staff_read:bulk_get' then return app.bulk_get(p);
    when 'staff_do:bulk_deal_create' then return app.bulk_deal_create(p);
    when 'staff_do:bulk_lines_import' then return app.bulk_lines_import(p);
    when 'staff_do:bulk_line_set' then return app.bulk_line_set(p);
    when 'staff_do:bulk_offer_send' then return app.bulk_offer_send(p);
    when 'staff_do:intake_missing' then return app.intake_missing(p);$n$);

-- Emails: the company's offer and its statement. Both also land in the account under Updates.
insert into app.notification_type (code, audience, category, label, notice_title, notice_body, notice_link) values
  ('bulk_offer_ready', 'seller', 'transactional', 'Bulk offer ready', 'Your bulk offer is ready', '{offer_price} for {device_count} devices. The offer is good until {offer_valid_until}.', '/account/sales/{sale_id}'),
  ('bulk_statement_ready', 'seller', 'transactional', 'Bulk statement ready', 'Your statement is ready', '{amount} paid for {device_count} devices. The statement lists every device and its erasure.', '/account/sales/{sale_id}');

update app.schema_marker set version = 31, applied_at = now();
