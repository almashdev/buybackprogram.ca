-- 0102: several different devices in one quote. A list is a set of lines, each its own model, storage, condition, carrier lock and
-- count. Every line with a current price is a frozen app.quote row (the same rules as a single quote); a line with no price is
-- "ask us" and never adds to the total. One send makes ONE lead with its lines (app.lead_item) and ONE sale that holds every
-- device at its own price. From the setting bulk_threshold up, the list goes to the business desk and fills the bulk deal.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

insert into app.setting (key, value, label, grp, is_public) values
  ('quote_list_max', '30', 'Most lines one quote list may have', 'pricing', true);

-- The lines of a request. unit_price_cents is copied from the frozen quote; null means "ask us".
create table app.lead_item (
  id               uuid primary key default gen_random_uuid(),
  lead_id          uuid not null references app.lead (id) on delete cascade,
  n                integer not null check (n between 1 and 500),
  quote_id         uuid references app.quote (id) on delete set null,
  model_id         uuid not null references app.device_model (id),
  model_name       text not null,
  storage          text check (storage ~ '^[0-9]{1,4}(GB|TB)$'),
  condition        text not null references app.condition_grade (id),
  carrier_locked   boolean not null default false,
  quantity         integer not null check (quantity between 1 and 2000),
  unit_price_cents integer check (unit_price_cents > 0),
  valid_until      timestamptz,
  unique (lead_id, n)
);
create index lead_item_quote on app.lead_item (quote_id);
create index lead_item_model on app.lead_item (model_id);
create index lead_item_condition on app.lead_item (condition);
alter table app.lead_item enable row level security;
revoke all on app.lead_item from public, anon, authenticated;

-- The carrier-locked price of an amount, in one place: app.price_for uses it, and so do the list, a bulk line and the grade.
create function app.locked_price(p_cents integer, p_locked boolean) returns integer language sql stable security definer set search_path = app, pg_temp as $$
  select case when not coalesce(p_locked, false) or p_cents is null then p_cents
    else greatest((round(p_cents * app.setting_num('carrier_locked_multiplier', 0.9) / r.x) * r.x)::integer, r.x) end
  from (select greatest(app.setting_num('quote_round_dollars', 5)::integer, 1) * 100 as x) r $$;
create or replace function app.price_for(p_model uuid, p_storage text, p_condition text, p_locked boolean, out price_cents integer, out set_on date)
language sql stable security definer set search_path = app, pg_temp as $$
  select app.locked_price(pc.price_cents, p_locked), pc.set_on from app.price_current(p_model, p_storage, p_condition) pc $$;

/* "3 devices: iPhone 13, iPad Air and 1 more model" (or the one device by its name). */
create function app.list_title(p_devices integer, p_names text[]) returns text language sql immutable set search_path = app as $$
  select case when p_devices = 1 then p_names[1] else p_devices || ' devices: ' || case cardinality(p_names)
    when 1 then p_names[1] when 2 then p_names[1] || ' and ' || p_names[2]
    else p_names[1] || ', ' || p_names[2] || ' and ' || (cardinality(p_names) - 2) || case when cardinality(p_names) = 3 then ' more model' else ' more models' end end end $$;

-- Prices a list. Each item is a frozen quote ({quote_id}) or a device ({model, storage, condition, carrier_locked, quantity});
-- a price sent by a browser is never read. A quote past its last day is priced again from today's table, or refused when
-- p.strict is set (the send step: nobody is sent a price they have not seen).
create function app.quote_list(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare it jsonb; q jsonb; r jsonb; v_lines jsonb := '[]'::jsonb; v_seen text[] := '{}'; v_names text[] := '{}'; v_total bigint := 0; v_dev integer := 0; v_ask integer := 0; v_until timestamptz;
  v_qty integer; v_strict boolean := coalesce((p ->> 'strict')::boolean, false); v_re boolean; m app.device_model; g app.condition_grade; v_max integer := app.setting_num('quote_list_max', 30)::integer; v_thr integer := app.setting_num('bulk_threshold', 10)::integer;
begin
  if jsonb_typeof(p -> 'items') is distinct from 'array' or jsonb_array_length(p -> 'items') = 0 then raise exception 'Add a device to your list first.' using errcode = 'P0001'; end if;
  if jsonb_array_length(p -> 'items') > v_max then raise exception 'A list can hold % lines. Send this one, then start another.', v_max using errcode = 'P0001'; end if;
  for it in select x from jsonb_array_elements(p -> 'items') x loop
    q := null; v_re := false;
    if nullif(it ->> 'quote_id', '') is not null then
      continue when it ->> 'quote_id' = any (v_seen);
      v_seen := v_seen || (it ->> 'quote_id');
      q := app.quote_get((it ->> 'quote_id')::uuid);
      if q is null and (v_strict or nullif(it ->> 'model', '') is null) then raise exception 'One price in your list was not found. Remove that device and add it again.' using errcode = 'P0001'; end if;
      if (q ->> 'expired')::boolean then
        if v_strict then raise exception 'A price in your list has passed its last day. Reload the page to see the price of today.' using errcode = 'P0001'; end if;
        it := q; v_re := true; q := null;
      end if;
    end if;
    if q is null then
      v_qty := least(greatest(coalesce((it ->> 'quantity')::integer, 1), 1), 2000);
      r := app.quote_make(jsonb_build_object('model', it ->> 'model', 'storage', it ->> 'storage', 'condition', it ->> 'condition', 'carrier_locked', coalesce((it ->> 'carrier_locked')::boolean, false), 'quantity', v_qty, 'visitor', p ->> 'visitor'));
      if not (r ->> 'ask_us')::boolean then q := app.quote_get((r ->> 'quote_id')::uuid);
      else
        select * into m from app.device_model where slug = it ->> 'model';
        select * into g from app.condition_grade where id = it ->> 'condition';
        if m.id is null or g.id is null then raise exception 'Choose the model, storage and condition of each device.' using errcode = 'P0001'; end if;
        q := jsonb_build_object('model', m.slug, 'model_name', m.name, 'storage', case when upper(it ->> 'storage') ~ '^[0-9]{1,4}(GB|TB)$' then upper(it ->> 'storage') end, 'condition', g.id, 'condition_label', g.label,
          'carrier_locked', coalesce((it ->> 'carrier_locked')::boolean, false), 'quantity', v_qty);
      end if;
    end if;
    v_qty := least((q ->> 'quantity')::integer, 2000);
    v_dev := v_dev + v_qty;
    if not (q ->> 'model_name' = any (v_names)) then v_names := v_names || (q ->> 'model_name'); end if;
    if q ->> 'quote_id' is null then v_ask := v_ask + v_qty;
    else v_total := v_total + (q ->> 'unit_price_cents')::bigint * v_qty; v_until := least(v_until, (q ->> 'valid_until')::timestamptz); end if;
    v_lines := v_lines || jsonb_build_array(jsonb_build_object('quote_id', q -> 'quote_id', 'ask_us', q ->> 'quote_id' is null, 'model', q -> 'model', 'model_name', q -> 'model_name', 'storage', q -> 'storage', 'condition', q -> 'condition',
      'condition_label', q -> 'condition_label', 'carrier_locked', q -> 'carrier_locked', 'quantity', v_qty, 'unit_price_cents', q -> 'unit_price_cents', 'line_cents', (q ->> 'unit_price_cents')::bigint * v_qty, 'valid_until', q -> 'valid_until', 'repriced', v_re));
  end loop;
  if v_total > 2000000000 then raise exception 'This list is too large for the form. Send the business team a message with your device list.' using errcode = 'P0001'; end if;
  return jsonb_build_object('lines', v_lines, 'total_cents', v_total, 'devices', v_dev, 'ask_us_devices', v_ask, 'valid_until', v_until, 'threshold', v_thr, 'route', case when v_dev >= v_thr then 'business' else 'online' end, 'title', app.list_title(v_dev, v_names));
end $$;

-- One line of an email or a page: the device in words, and its price.
create function app.list_rows(p_lines jsonb) returns jsonb language sql stable set search_path = app as $$
  select coalesce(jsonb_agg(jsonb_build_object('label', concat_ws(', ', x ->> 'model_name', x ->> 'storage', x ->> 'condition_label', case when (x ->> 'carrier_locked')::boolean then 'carrier locked' end) || case when (x ->> 'quantity')::integer > 1 then ' x ' || (x ->> 'quantity') else '' end,
    'amount', case when x ->> 'unit_price_cents' is null then 'Ask us' else app.money((x ->> 'unit_price_cents')::integer) || case when (x ->> 'quantity')::integer > 1 then ' each' else '' end end) order by o), '[]'::jsonb)
  from jsonb_array_elements(coalesce(p_lines, '[]'::jsonb)) with ordinality t(x, o) $$;
create function app.list_vars(p_list jsonb) returns jsonb language sql stable set search_path = app as $$
  select case when p_list is null then jsonb_build_object('has_list', false, 'device_rows', '[]'::jsonb, 'has_ask', false, 'list_total', '')
    else jsonb_build_object('has_list', true, 'device_rows', app.list_rows(p_list -> 'lines'), 'has_ask', (p_list ->> 'ask_us_devices')::integer > 0,
      'list_total', case when (p_list ->> 'total_cents')::bigint > 0 then app.money((p_list ->> 'total_cents')::bigint::integer) else 'Ask us' end,
      'quote_price', case when (p_list ->> 'total_cents')::bigint > 0 then app.money((p_list ->> 'total_cents')::bigint::integer) else '' end,
      'quote_valid_until', coalesce(to_char((p_list ->> 'valid_until')::timestamptz at time zone 'America/Toronto', 'FMMonth FMDD'), '')) end $$;

-- The lines of a saved request, in the same shape as app.quote_list (null for a request with one device).
create function app.lead_list(p_lead uuid) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select case when count(*) = 0 then null else jsonb_build_object('devices', sum(i.quantity), 'total_cents', coalesce(sum(i.unit_price_cents::bigint * i.quantity), 0), 'ask_us_devices', coalesce(sum(i.quantity) filter (where i.unit_price_cents is null), 0),
    'valid_until', min(i.valid_until), 'expired', coalesce(min(i.valid_until) < now(), false),
    'lines', jsonb_agg(jsonb_build_object('n', i.n, 'ask_us', i.unit_price_cents is null, 'model', m.slug, 'model_name', i.model_name, 'storage', i.storage, 'condition', i.condition, 'condition_label', g.label, 'carrier_locked', i.carrier_locked,
      'quantity', i.quantity, 'unit_price_cents', i.unit_price_cents, 'line_cents', i.unit_price_cents::bigint * i.quantity, 'valid_until', i.valid_until, 'expired', coalesce(i.valid_until < now(), false)) order by i.n)) end
  from app.lead_item i join app.device_model m on m.id = i.model_id join app.condition_grade g on g.id = i.condition where i.lead_id = p_lead $$;
create function app.lead_list_ready(p_lead uuid) returns boolean language sql stable security definer set search_path = app, pg_temp as $$
  select count(*) > 0 and bool_and(unit_price_cents is not null and valid_until > now()) and sum(quantity) < app.setting_num('bulk_threshold', 10) from app.lead_item where lead_id = p_lead $$;

-- lead_capture: one lead for the whole list.
select pg_temp.patch_fn('app.lead_capture(jsonb)'::regprocedure, $o$v_dedupe text := nullif(p ->> 'dedupe_key', '');
begin$o$, $n$v_dedupe text := nullif(p ->> 'dedupe_key', ''); v_list jsonb;
begin$n$);
select pg_temp.patch_fn('app.lead_capture(jsonb)'::regprocedure, $o$is null and (p ->> 'quote_id') is null then$o$, $n$is null and (p ->> 'quote_id') is null and jsonb_typeof(p -> 'items') is distinct from 'array' then$n$);
select pg_temp.patch_fn('app.lead_capture(jsonb)'::regprocedure, $o$  if (p ->> 'quote_id') is not null then
    v_quote :=$o$, $n$  if v_kind in ('sell', 'bulk', 'ask_us') and jsonb_typeof(p -> 'items') = 'array' then
    v_list := app.quote_list(jsonb_build_object('items', p -> 'items', 'visitor', p ->> 'visitor', 'strict', true));
    if v_list ->> 'route' = 'business' and v_kind <> 'bulk' then
      raise exception '% devices or more go to our business team for one quote. Add your company name in the business form.', v_list ->> 'threshold' using errcode = 'P0001';
    end if;
    v_kind := case when v_list ->> 'route' = 'business' then 'bulk' when (v_list ->> 'total_cents')::bigint = 0 then 'ask_us' else 'sell' end;
    v_value := nullif(least((v_list ->> 'total_cents')::bigint, 2147483647), 0)::integer;
    v_dev := (v_dev - 'storage' - 'condition_label') || jsonb_build_object('model_name', v_list ->> 'title', 'quantity', v_list -> 'devices', 'lines', jsonb_array_length(v_list -> 'lines'));
    p := (p - 'quote_id') || case when v_kind = 'bulk' then jsonb_build_object('device_count', v_list ->> 'devices', 'device_types', left(split_part(v_list ->> 'title', ': ', 2), 200)) else '{"device_count": null, "device_types": null}'::jsonb end;
  end if;
  if (p ->> 'quote_id') is not null then
    v_quote :=$n$);
select pg_temp.patch_fn('app.lead_capture(jsonb)'::regprocedure, $o$v_dev ->> 'condition', v_quote is not null, v_visits$o$, $n$v_dev ->> 'condition', v_quote is not null or (v_list ->> 'total_cents')::bigint > 0, v_visits$n$);
select pg_temp.patch_fn('app.lead_capture(jsonb)'::regprocedure, $o$  returning id, token into v_id, v_token;
$o$, $n$  returning id, token into v_id, v_token;
  if v_list is not null then
    insert into app.lead_item (lead_id, n, quote_id, model_id, model_name, storage, condition, carrier_locked, quantity, unit_price_cents, valid_until)
    select v_id, o, (x ->> 'quote_id')::uuid, m.id, m.name, x ->> 'storage', x ->> 'condition', (x ->> 'carrier_locked')::boolean, (x ->> 'quantity')::integer, (x ->> 'unit_price_cents')::integer, (x ->> 'valid_until')::timestamptz
    from jsonb_array_elements(v_list -> 'lines') with ordinality t(x, o) join app.device_model m on m.slug = x ->> 'model';
  end if;
$n$);
select pg_temp.patch_fn('app.lead_capture(jsonb)'::regprocedure, $o$'first_reply_minutes', v_mins::text);$o$, $n$'first_reply_minutes', v_mins::text) || app.list_vars(v_list);$n$);

-- Reads: the staff lead, the seller's request page, the quotes list.
select pg_temp.patch_fn('app.lead_get(jsonb)'::regprocedure, $o$jsonb_build_object('message', l.message,$o$, $n$jsonb_build_object('list', app.lead_list(l.id), 'message', l.message,$n$);
select pg_temp.patch_fn('app.my_request(text)'::regprocedure, $o$jsonb_build_object('kind', l.kind,$o$, $n$jsonb_build_object('list', app.lead_list(l.id), 'kind', l.kind,$n$);
select pg_temp.patch_fn('app.my_request(text)'::regprocedure, $o$and exists (select 1 from app.quote q where q.id = l.quote_id and q.valid_until > now() and q.quantity <= 9))$o$,
  $n$and (exists (select 1 from app.quote q where q.id = l.quote_id and q.valid_until > now() and q.quantity < app.setting_num('bulk_threshold', 10)) or app.lead_list_ready(l.id)))$n$);
select pg_temp.patch_fn('app.quotes_list(jsonb)'::regprocedure, $o$(select l.id from app.lead l where l.quote_id = q.id limit 1)$o$, $n$coalesce((select l.id from app.lead l where l.quote_id = q.id limit 1), (select i.lead_id from app.lead_item i where i.quote_id = q.id limit 1))$n$);
-- a quote that was sent as part of a list is finished: no "finish your request" email and no automatic second lead
select pg_temp.patch_fn('app.leads_tick()'::regprocedure, $o$(select 1 from app.lead ld where ld.quote_id = qt.id)$o$, $n$(select 1 from app.lead ld where ld.quote_id = qt.id) and not exists (select 1 from app.lead_item li where li.quote_id = qt.id)$n$);
select pg_temp.patch_fn('app.sales_tick()'::regprocedure, $o$(select 1 from app.lead l where l.quote_id = qt.id)$o$, $n$(select 1 from app.lead l where l.quote_id = qt.id) and not exists (select 1 from app.lead_item li where li.quote_id = qt.id)$n$);
-- merging two leads keeps the device list when the one that stays has none
select pg_temp.patch_fn('app.lead_merge(jsonb)'::regprocedure, $o$  update app.lead_note set lead_id = k.id where lead_id = d.id;$o$, $n$  update app.lead_note set lead_id = k.id where lead_id = d.id;
  if k.quote_id is null and not exists (select 1 from app.lead_item where lead_id = k.id) then update app.lead_item set lead_id = k.id where lead_id = d.id; end if;$n$);

-- One sale for the list. p_units holds the price of each line that is bought: {"1": 30500, "2": 21000}.
create function app.list_sale(l app.lead, p_units jsonb, p_bonus integer, p_choices jsonb, p_route text, p_status text, p_until timestamptz) returns uuid language plpgsql security definer set search_path = app, pg_temp as $$
declare v_id uuid; v_qty integer; v_cents bigint; v_title text;
begin
  select sum(quantity), sum((p_units ->> n::text)::bigint * quantity) into v_qty, v_cents from app.lead_item where lead_id = l.id and p_units ? n::text;
  select app.list_title(v_qty, array_agg(x.t order by x.n)) into v_title from (select case when v_qty = 1 then model_name || coalesce(', ' || storage, '') else model_name end t, min(n) n from app.lead_item where lead_id = l.id and p_units ? n::text group by 1) x;
  insert into app.sale (code, lead_id, title, quantity, bonus_cents, offer_cents, route, choices, contact, owner_id, created_by, status, offered_at, expires_at)
  values (app.sale_code(), l.id, v_title, v_qty, p_bonus * v_qty, v_cents + p_bonus * v_qty, coalesce(nullif(p_route, ''), nullif(l.device ->> 'route', ''), 'mail'), p_choices,
    jsonb_strip_nulls(jsonb_build_object('name', l.name, 'email', l.email, 'phone', l.phone)), coalesce(l.owner_id, app.staff_now()), app.staff_now(), p_status, case when p_status = 'offered' then now() end, p_until)
  returning id into v_id;
  insert into app.sale_device (sale_id, n, model_id, model_name, storage, quoted_condition, carrier_locked, unit_cents)
  select v_id, row_number() over (order by i.n, k), i.model_id, i.model_name, i.storage, i.condition, i.carrier_locked, (p_units ->> i.n::text)::integer
  from app.lead_item i cross join generate_series(1, i.quantity) k where i.lead_id = l.id and p_units ? i.n::text;
  return v_id;
end $$;

select pg_temp.patch_fn('app.accept_now(text)'::regprocedure, $o$  select * into q from app.quote where id = l.quote_id;
  if q.id is null or q.valid_until < now() or l.kind <> 'sell' or q.quantity > 9 then$o$, $n$  select * into q from app.quote where id = l.quote_id;
  if l.kind = 'sell' and l.email is not null and app.lead_list_ready(l.id) then
    v_id := app.list_sale(l, (select jsonb_object_agg(n, unit_price_cents) from app.lead_item where lead_id = l.id), 0, '{}'::jsonb, null, 'offered', (select min(valid_until) from app.lead_item where lead_id = l.id));
    select token into v_token from app.sale where id = v_id;
  elsif q.id is null or q.valid_until < now() or l.kind <> 'sell' or q.quantity >= app.setting_num('bulk_threshold', 10) then$n$);
select pg_temp.patch_fn('app.accept_now(text)'::regprocedure, $o$  select * into m from app.device_model where id = q.model_id;
  insert into app.sale (code, lead_id, quote_id, title, quantity, offer_cents, route, contact, owner_id, status, offered_at, expires_at)
  values (app.sale_code(), l.id, q.id, m.name || ', ' || q.storage || case when q.quantity > 1 then ' (' || q.quantity || ')' else '' end, q.quantity, q.unit_price_cents * q.quantity, coalesce(nullif(l.device ->> 'route', ''), 'mail'),
    jsonb_strip_nulls(jsonb_build_object('name', l.name, 'email', l.email, 'phone', l.phone)), l.owner_id, 'offered', now(), q.valid_until)
  returning id, token into v_id, v_token;
  for i in 1..q.quantity loop
    insert into app.sale_device (sale_id, n, model_id, model_name, storage, quoted_condition, carrier_locked, unit_cents) values (v_id, i, m.id, m.name, q.storage, q.condition, q.carrier_locked, q.unit_price_cents);
  end loop;$o$, $n$  if v_id is null then
  select * into m from app.device_model where id = q.model_id;
  insert into app.sale (code, lead_id, quote_id, title, quantity, offer_cents, route, contact, owner_id, status, offered_at, expires_at)
  values (app.sale_code(), l.id, q.id, m.name || ', ' || q.storage || case when q.quantity > 1 then ' (' || q.quantity || ')' else '' end, q.quantity, q.unit_price_cents * q.quantity, coalesce(nullif(l.device ->> 'route', ''), 'mail'),
    jsonb_strip_nulls(jsonb_build_object('name', l.name, 'email', l.email, 'phone', l.phone)), l.owner_id, 'offered', now(), q.valid_until)
  returning id, token into v_id, v_token;
  for i in 1..q.quantity loop
    insert into app.sale_device (sale_id, n, model_id, model_name, storage, quoted_condition, carrier_locked, unit_cents) values (v_id, i, m.id, m.name, q.storage, q.condition, q.carrier_locked, q.unit_price_cents);
  end loop;
  end if;$n$);
select pg_temp.patch_fn('app.accept_now(text)'::regprocedure, $o$'A seller took their quote online: ' || m.name,$o$, $n$'A seller took their quote online: ' || (select title from app.sale where id = v_id),$n$);

-- Staff make the offer for a list: price_<n> is the price in cents for line n (empty: the quote, or the table once the quote
-- has passed), skip_<n> leaves a line out. A line with no price at all must be priced or left out. Same margin rule as one device.
create function app.offer_create_list(l app.lead, p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare i app.lead_item; v_table integer; v_unit integer; v_frozen integer; v_units jsonb := '{}'::jsonb; v_skip text[] := '{}'; v_bonus integer := 0; v_choices jsonb := '{}'::jsonb; v_id uuid; v_name text;
begin
  for i in select * from app.lead_item where lead_id = l.id order by n loop
    v_name := concat_ws(' ', i.model_name, i.storage);
    if coalesce((p ->> ('skip_' || i.n))::boolean, false) then v_skip := v_skip || v_name; continue; end if;
    v_table := (select pc.price_cents from app.price_for(i.model_id, i.storage, i.condition, i.carrier_locked) pc);
    v_frozen := case when i.valid_until > now() then i.unit_price_cents end;
    v_unit := coalesce((p ->> ('price_' || i.n))::integer, v_frozen, v_table);
    if v_unit is null then raise exception 'Line % (%) has no current price. Enter the price to offer, or leave the line out.', i.n, v_name using errcode = 'P0001'; end if;
    if v_unit <= 0 or v_unit > 1000000 then raise exception 'The price must be above zero and at most $10,000 a device.' using errcode = 'P0001'; end if;
    if app.role_now() <> 'admin' and v_unit > coalesce(greatest(v_table, v_frozen), 0) * (1 + app.setting_num('offer_adjust_max_pct', 10) / 100.0) then
      raise exception 'Line % (%) is above the price table by more than the allowed margin, or has no table price. Ask an Admin to make this offer.', i.n, v_name using errcode = 'P0001';
    end if;
    v_units := v_units || jsonb_build_object(i.n::text, v_unit);
  end loop;
  if v_units = '{}'::jsonb then raise exception 'Keep at least one device in the offer.' using errcode = 'P0001'; end if;
  if coalesce((p ->> 'box')::boolean, false) then v_bonus := v_bonus + app.setting_num('bonus_box_cents', 0)::integer; v_choices := v_choices || '{"box": true}'; end if;
  if coalesce((p ->> 'charger')::boolean, false) then v_bonus := v_bonus + app.setting_num('bonus_charger_cents', 0)::integer; v_choices := v_choices || '{"charger": true}'; end if;
  v_id := app.list_sale(l, v_units, v_bonus, v_choices, p ->> 'route', 'requested', null);
  if cardinality(v_skip) > 0 then insert into app.lead_note (lead_id, author, body, kind) values (l.id, app.staff_now(), 'Left out of the offer: ' || array_to_string(v_skip, ', ') || '.', 'note'); end if;
  update app.lead set owner_id = coalesce(owner_id, app.staff_now()), claimed_at = coalesce(claimed_at, now()), updated_at = now() where id = l.id;
  perform app.live_bump(array['sales', 'leads']);
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;
select pg_temp.patch_fn('app.offer_create(jsonb)'::regprocedure, $o$  if l.quote_id is not null then select * into q$o$, $n$  if exists (select 1 from app.lead_item where lead_id = l.id) then return app.offer_create_list(l, p); end if;
  if l.quote_id is not null then select * into q$n$);

-- The bulk deal opens with the list filled in: a frozen price still in its window is kept, the rest is priced from the table.
alter table app.bulk_line add column carrier_locked boolean not null default false;
-- a 1TB device was refused as "Storage size missing" although the price table sells it
alter table app.bulk_line drop constraint bulk_line_storage_check;
alter table app.bulk_line add constraint bulk_line_storage_check check (storage is null or storage ~ '^[0-9]{1,4}(GB|TB)$');
select pg_temp.patch_fn('app.bulk_lines_import(jsonb)'::regprocedure, '^[0-9]{2,4}(GB|TB)$', '^[0-9]{1,4}(GB|TB)$');
select pg_temp.patch_fn('app.bulk_line_set(jsonb)'::regprocedure, '^[0-9]{2,4}(GB|TB)$', '^[0-9]{1,4}(GB|TB)$');
select pg_temp.patch_fn('app.bulk_lines_import(jsonb)'::regprocedure, 'b.by_hand := false;', 'b.by_hand := false; b.carrier_locked := false;');
select pg_temp.patch_fn('app.bulk_line_price(app.bulk_line)'::regprocedure, 'app.bulk_unit(b.table_cents)', 'app.bulk_unit(app.locked_price(b.table_cents, b.carrier_locked))');
select pg_temp.patch_fn('app.bulk_offer_send(jsonb)'::regprocedure, 'storage, quoted_condition, unit_cents, imei)', 'storage, quoted_condition, carrier_locked, unit_cents, imei)');
select pg_temp.patch_fn('app.bulk_offer_send(jsonb)'::regprocedure, 'b.storage, b.condition, b.unit_cents, b.imei)', 'b.storage, b.condition, b.carrier_locked, b.unit_cents, b.imei)');
create function app.bulk_from_list(p_sale uuid, p_lead uuid) returns integer language plpgsql security definer set search_path = app, pg_temp as $$
declare i app.lead_item; b app.bulk_line; v_n integer := 0;
begin
  for i in select * from app.lead_item where lead_id = p_lead order by n loop
    b := null; v_n := v_n + 1;
    b.id := gen_random_uuid(); b.sale_id := p_sale; b.n := v_n; b.model_id := i.model_id; b.model_name := i.model_name; b.storage := i.storage; b.condition := i.condition; b.quantity := i.quantity; b.carrier_locked := i.carrier_locked; b.created_at := now();
    b.raw := left(concat_ws(', ', i.model_name, i.storage, i.condition, i.quantity::text, case when i.carrier_locked then 'carrier locked' end), 300);
    b.by_hand := i.unit_price_cents is not null and i.valid_until > now();
    if b.by_hand then b.unit_cents := app.bulk_unit(i.unit_price_cents); end if;
    b := app.bulk_line_price(b);
    insert into app.bulk_line select b.*;
  end loop;
  return v_n;
end $$;
select pg_temp.patch_fn('app.bulk_deal_create(jsonb)'::regprocedure, $o$  returning id into v_id;$o$, $n$  returning id into v_id;
  if app.bulk_from_list(v_id, l.id) > 0 then update app.sale set title = left(v_company, 80) || ': ' || (select sum(quantity) from app.bulk_line where sale_id = v_id) || ' devices' where id = v_id; end if;$n$);

-- Every email about a sale with several devices can list them, and the bill of sale names the price of each.
create function app.sale_list_vars(s app.sale) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('has_list', s.kind <> 'bulk' and s.quantity > 1, 'device_rows', case when s.kind = 'bulk' or s.quantity = 1 then '[]'::jsonb else (
    select coalesce(jsonb_agg(jsonb_build_object('label', concat_ws(', ', x.model_name, x.storage, x.label) || case when x.k > 1 then ' x ' || x.k else '' end, 'amount', app.money(x.unit_cents) || case when x.k > 1 then ' each' else '' end,
      'final', coalesce(app.money(x.final_unit_cents), 'as agreed') || case when x.k > 1 then ' each' else '' end) order by x.n), '[]'::jsonb)
    from (select d.model_name, d.storage, g.label, d.unit_cents, d.final_unit_cents, count(*) k, min(d.n) n from app.sale_device d join app.condition_grade g on g.id = d.quoted_condition where d.sale_id = s.id group by 1, 2, 3, 4, 5) x) end) $$;
select pg_temp.patch_fn('app.sale_vars(app.sale)'::regprocedure, $o$'return_days', app.setting_num('return_days', 7)::text)$o$, $n$'return_days', app.setting_num('return_days', 7)::text) || app.sale_list_vars(s)$n$);
select pg_temp.patch_fn('app.bill_of_sale_text(app.sale,text,text,text)'::regprocedure, $o$(select string_agg(d.model_name || coalesce(' ' || d.storage, '') || ' (' || g.label || ')', '; ' order by d.n)$o$,
  $n$(select string_agg(d.model_name || coalesce(' ' || d.storage, '') || ' (' || g.label || case when s.quantity > 1 then ', ' || app.money(d.unit_cents) else '' end || ')', '; ' order by d.n)$n$);

revoke all on function app.locked_price(integer, boolean), app.list_title(integer, text[]), app.quote_list(jsonb), app.list_rows(jsonb), app.list_vars(jsonb), app.lead_list(uuid), app.lead_list_ready(uuid),
  app.list_sale(app.lead, jsonb, integer, jsonb, text, text, timestamptz), app.offer_create_list(app.lead, jsonb), app.bulk_from_list(uuid, uuid), app.sale_list_vars(app.sale) from public, anon, authenticated, service_role;
grant execute on function app.quote_list(jsonb) to service_role;
update app.schema_marker set version = 102, applied_at = now();
