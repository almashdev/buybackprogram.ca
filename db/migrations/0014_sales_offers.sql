-- BuyBack 0014: sellers, sales, the status flow, one offer per request, acceptance with the bill of sale, messages.
-- Ported from CarmaCars 0011_status_flows, 0129_offers_and_rentals, 0177_one_offer_per_request, 0250_choices_drive_charges,
-- 0502_reopen_offer_and_change_while_out, 0540_booked_when_accepted, 0720_no_paper_signatures, 0741_r33h_expired_offers_become_leads
-- and the customer sign-in rows. Changed: the work item is a sale (we pay the seller); a sale holds one row per device;
-- money goes out, so nothing is charged; the agreement is a bill of sale with the seller's declarations.

-- ---------------------------------------------------------------- sellers (accounts are made at acceptance)
create table app.seller (
  id               uuid primary key default gen_random_uuid(),
  email            text not null unique check (email = lower(email)),
  name             text,
  phone            text,
  address          jsonb not null default '{}'::jsonb,
  payout_method    text,
  payout_detail    text,
  password_hash    text,
  email_verified_at timestamptz,
  id_verified_at   timestamptz,
  id_verified_until timestamptz,
  terms_version    integer,
  created_at       timestamptz not null default now(),
  last_sign_in_at  timestamptz,
  deleted_at       timestamptz
);
create index seller_phone on app.seller (phone) where phone is not null;
create table app.seller_session (
  token_hash text primary key,
  seller_id  uuid not null references app.seller (id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  ua         text
);
create index seller_session_seller on app.seller_session (seller_id);
create table app.seller_link (
  token_hash text primary key,
  seller_id  uuid not null references app.seller (id) on delete cascade,
  purpose    text not null check (purpose in ('sign_in', 'reset', 'set_password')),
  expires_at timestamptz not null,
  used_at    timestamptz
);
create index seller_link_seller on app.seller_link (seller_id);

-- ---------------------------------------------------------------- sales
create table app.sale (
  id            uuid primary key default gen_random_uuid(),
  code          text not null unique check (code ~ '^BB-[A-Z0-9]{6}$'),
  token         text not null unique default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  lead_id       uuid unique references app.lead (id) on delete set null,
  seller_id     uuid references app.seller (id) on delete set null,
  quote_id      uuid references app.quote (id) on delete set null,
  kind          text not null default 'online' check (kind in ('online', 'walk_in', 'bulk')),
  status        text not null default 'requested',
  title         text not null,
  quantity      integer not null default 1 check (quantity between 1 and 2000),
  bonus_cents   integer not null default 0 check (bonus_cents >= 0),
  offer_cents   integer not null check (offer_cents >= 0),
  final_cents   integer check (final_cents >= 0),
  route         text check (route in ('mail', 'dropoff', 'pickup')),
  choices       jsonb not null default '{}'::jsonb,
  contact       jsonb not null default '{}'::jsonb,
  owner_id      uuid references app.staff (id) on delete set null,
  created_by    uuid references app.staff (id) on delete set null,
  offered_at    timestamptz,
  expires_at    timestamptz,
  reminded_at   timestamptz,
  accepted_at   timestamptz,
  accepted_by   text,
  label_carrier text,
  label_tracking text,
  label_sent_at timestamptz,
  dropoff_at    timestamptz,
  received_at   timestamptz,
  received_by   uuid references app.staff (id) on delete set null,
  inspected_at  timestamptz,
  final_offer_reason text,
  final_offer_at timestamptz,
  final_offer_reminded_at timestamptz,
  final_decided_at timestamptz,
  return_reason text,
  return_due_by date,
  return_tracking text,
  returned_at   timestamptz,
  paid_at       timestamptz,
  closed_at     timestamptz,
  cancelled_reason text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index sale_seller on app.sale (seller_id);
create index sale_quote on app.sale (quote_id);
create index sale_owner on app.sale (owner_id);
create index sale_created_by on app.sale (created_by);
create index sale_received_by on app.sale (received_by);
create index sale_status on app.sale (status, updated_at desc);

create table app.sale_device (
  id               uuid primary key default gen_random_uuid(),
  sale_id          uuid not null references app.sale (id) on delete cascade,
  n                integer not null,
  model_id         uuid references app.device_model (id) on delete set null,
  model_name       text not null,
  storage          text,
  quoted_condition text not null references app.condition_grade (id),
  carrier_locked   boolean not null default false,
  unit_cents       integer not null check (unit_cents >= 0),
  imei             text check (imei ~ '^[0-9]{15}$'),
  serial           text check (serial ~ '^[A-Z0-9]{6,20}$'),
  graded_condition text references app.condition_grade (id),
  checklist        jsonb not null default '{}'::jsonb,
  grade_note       text,
  lock_state       text not null default 'unknown' check (lock_state in ('unknown', 'none', 'activation_lock', 'managed', 'passcode')),
  wiped            boolean not null default false,
  imei_check       text not null default 'pending' check (imei_check in ('pending', 'clear', 'flagged')),
  imei_check_note  text,
  imei_checked_by  uuid references app.staff (id) on delete set null,
  imei_checked_at  timestamptz,
  final_unit_cents integer check (final_unit_cents >= 0),
  graded_by        uuid references app.staff (id) on delete set null,
  graded_at        timestamptz,
  unique (sale_id, n)
);
create index sale_device_model on app.sale_device (model_id);
create index sale_device_quoted on app.sale_device (quoted_condition);
create index sale_device_graded on app.sale_device (graded_condition);
create index sale_device_graded_by on app.sale_device (graded_by);
create index sale_device_checked_by on app.sale_device (imei_checked_by);
create index sale_device_imei on app.sale_device (imei) where imei is not null;

-- The status flow: a sale moves only along a listed step, and every move is kept.
create table app.sale_flow (
  from_status text not null,
  to_status   text not null,
  primary key (from_status, to_status)
);
insert into app.sale_flow (from_status, to_status) values
  ('requested', 'offered'), ('requested', 'accepted'), ('requested', 'cancelled'),
  ('offered', 'accepted'), ('offered', 'declined'), ('offered', 'expired'), ('offered', 'cancelled'),
  ('expired', 'offered'), ('declined', 'offered'),
  ('accepted', 'label_sent'), ('accepted', 'dropoff_booked'), ('accepted', 'received'), ('accepted', 'cancelled'),
  ('label_sent', 'received'), ('label_sent', 'dropoff_booked'), ('label_sent', 'cancelled'),
  ('dropoff_booked', 'received'), ('dropoff_booked', 'label_sent'), ('dropoff_booked', 'cancelled'),
  ('received', 'inspected'), ('received', 'final_offer_sent'), ('received', 'return_due'),
  ('inspected', 'paid_out'), ('inspected', 'final_offer_sent'), ('inspected', 'return_due'),
  ('final_offer_sent', 'final_offer_accepted'), ('final_offer_sent', 'return_due'),
  ('final_offer_accepted', 'paid_out'), ('final_offer_accepted', 'return_due'),
  ('return_due', 'returned'), ('paid_out', 'closed');
alter table app.sale add constraint sale_status_known check (status in ('requested', 'offered', 'accepted', 'label_sent', 'dropoff_booked', 'received', 'inspected',
  'final_offer_sent', 'final_offer_accepted', 'paid_out', 'closed', 'declined', 'expired', 'return_due', 'returned', 'cancelled'));
create table app.sale_history (
  id          bigint generated always as identity primary key,
  sale_id     uuid not null references app.sale (id) on delete cascade,
  from_status text,
  to_status   text not null,
  at          timestamptz not null default now(),
  actor       text not null default 'system'
);
create index sale_history_sale on app.sale_history (sale_id, at);
create function app.sale_flow_guard() returns trigger language plpgsql security definer set search_path = app as $$
begin
  if tg_op = 'INSERT' then
    insert into app.sale_history (sale_id, from_status, to_status, actor) values (new.id, null, new.status, coalesce(nullif(current_setting('app.staff_id', true), ''), 'system'));
    return new;
  end if;
  if new.status is distinct from old.status then
    if not exists (select 1 from app.sale_flow where from_status = old.status and to_status = new.status) then
      raise exception 'A sale cannot go from % to %.', replace(old.status, '_', ' '), replace(new.status, '_', ' ') using errcode = 'P0001';
    end if;
    insert into app.sale_history (sale_id, from_status, to_status, actor) values (new.id, old.status, new.status, coalesce(nullif(current_setting('app.staff_id', true), ''), nullif(current_setting('app.actor', true), ''), 'system'));
    new.updated_at := now();
  end if;
  return new;
end $$;
create trigger sale_flow_insert after insert on app.sale for each row execute function app.sale_flow_guard();
create trigger sale_flow_update before update on app.sale for each row execute function app.sale_flow_guard();

create table app.sale_note (
  id      uuid primary key default gen_random_uuid(),
  sale_id uuid not null references app.sale (id) on delete cascade,
  body    text not null check (length(body) between 1 and 2000),
  author  uuid references app.staff (id) on delete set null,
  at      timestamptz not null default now()
);
create index sale_note_sale on app.sale_note (sale_id, at desc);
create index sale_note_author on app.sale_note (author);
create table app.sale_message (
  id       uuid primary key default gen_random_uuid(),
  sale_id  uuid not null references app.sale (id) on delete cascade,
  sender   text not null check (sender in ('staff', 'seller')),
  staff_id uuid references app.staff (id) on delete set null,
  body     text not null check (length(body) between 1 and 4000),
  at       timestamptz not null default now(),
  read_at  timestamptz
);
create index sale_message_sale on app.sale_message (sale_id, at);
create index sale_message_staff on app.sale_message (staff_id);

-- The bill of sale as signed: the exact wording, its fingerprint and who signed. Never changed afterwards.
create table app.agreement (
  id               uuid primary key default gen_random_uuid(),
  sale_id          uuid not null references app.sale (id) on delete cascade,
  kind             text not null default 'bill_of_sale' check (kind in ('bill_of_sale', 'bulk_agreement')),
  template_version integer not null,
  body             text not null,
  sha256           text not null,
  signer_name      text not null,
  signer_email     text,
  declarations     jsonb not null,
  signer_ip_key    text,
  signer_ua        text,
  signed_at        timestamptz not null default now(),
  unique (sale_id, kind)
);
create function app.agreement_no_change() returns trigger language plpgsql set search_path = app as $$ begin raise exception 'A signed agreement cannot be changed.'; end $$;
create trigger agreement_no_update before update on app.agreement for each row execute function app.agreement_no_change();

alter table app.legal_text drop constraint legal_text_code_check;
alter table app.legal_text add constraint legal_text_code_check check (code in ('privacy', 'terms', 'bill_of_sale', 'bulk_agreement'));
insert into app.legal_text (code, version, title, body_md) values ('bill_of_sale', 1, 'Bill of sale', $md$
BILL OF SALE

Sale {{sale_code}}, dated {{date}}.

Seller: {{seller_name}}, {{seller_address}}.
Buyer: BuyBack Program.

1. What is sold. The seller sells to the buyer the following: {{devices}}.

2. Price. The buyer pays the seller {{offer_price}} in total, by {{payout_method}}. The price is based on the condition the seller described. The buyer inspects each device when it arrives. If the condition differs, the buyer sends a revised offer. The seller may accept it, or decline it and have the device returned at no cost.

3. The seller declares that:
(a) the seller owns each device, or has the right to sell it, and it is free of any loan, lease, payment plan or other claim;
(b) no device is reported lost or stolen;
(c) the seller has signed out of every account on each device (including Find My and Google accounts), switched off any activation lock, and erased the device, or will do so before sending it;
(d) the information the seller gave about each device is true.

4. Ownership passes to the buyer when the buyer pays the seller.

5. Data. The buyer erases every device it buys. The seller is responsible for backing up anything the seller wants to keep before sending the device.

6. If a declaration in section 3 is untrue, the buyer may cancel the sale, and the seller returns any amount paid.

7. This bill of sale is signed electronically. The seller's typed name, the date and time and a fingerprint of this text are recorded with it. The laws of Ontario and of Canada apply.
$md$);

insert into app.setting (key, value, label, grp, is_public) values
  ('offer_valid_days', '7', 'Days an offer stays open', 'sales', false),
  ('offer_reminder_hours', '48', 'Hours before expiry that the offer reminder goes', 'sales', false),
  ('offer_adjust_max_pct', '10', 'How far above the price table Sales may offer, percent (more needs an Admin)', 'sales', false),
  ('accept_now_enabled', 'true', 'Sellers may accept a valid quote at once, without waiting for a reply', 'sales', true),
  ('bonus_box_cents', '0', 'Bonus for the original box, in cents (0 shows no bonus)', 'sales', false),
  ('bonus_charger_cents', '0', 'Bonus for the original charger, in cents (0 shows no bonus)', 'sales', false),
  ('final_offer_days', '7', 'Days a seller has to answer a revised offer', 'sales', false),
  ('return_days', '7', 'Days within which a declined device is sent back', 'sales', true),
  ('dropoff_address_text', '""', 'Drop-off address sent with an accepted offer', 'sales', false),
  ('label_carrier_default', '"Canada Post"', 'Carrier named on prepaid labels', 'sales', false),
  ('payout_etransfer_enabled', 'true', 'Pay by Interac e-Transfer', 'payout', false),
  ('payout_cash_enabled', 'false', 'Pay in cash at drop-off (the old site offered this)', 'payout', false),
  ('payout_crypto_enabled', 'false', 'Pay in crypto (the old site offered this)', 'payout', false),
  ('payout_cheque_enabled', 'false', 'Pay by cheque (the old site offered this)', 'payout', false),
  ('payout_finance_limit_cents', '100000', 'Largest payout Finance may send without an Admin approval, in cents', 'payout', false),
  ('payout_promise_hours', '24', 'Hours after the final price is settled before a payout counts as late', 'payout', false),
  ('id_check_required', 'true', 'A seller must pass the ID check before any payout', 'identity', false),
  ('id_valid_months', '24', 'Months an approved ID check stays good', 'identity', false),
  ('id_image_retention_days', '30', 'Days an ID image is kept after it is reviewed', 'identity', false),
  ('seller_session_days', '30', 'Days a seller stays signed in', 'identity', false);
update app.setting set label = 'Payout methods named in copy (used only while every payout switch is off)', is_public = false where key = 'payout_methods_text';

-- The payout methods that are switched on, in the order they are offered.
create function app.payout_methods() returns jsonb
language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'label', m.label, 'detail_label', m.detail_label) order by m.sort), '[]'::jsonb)
  from (values ('etransfer', 'Interac e-Transfer', 'Email address for the e-Transfer', 1), ('cash', 'cash at drop-off', null, 2),
    ('crypto', 'crypto', 'Wallet address and network', 3), ('cheque', 'cheque', null, 4)) m (id, label, detail_label, sort)
  where app.setting_bool('payout_' || m.id || '_enabled', false) $$;
create function app.payout_methods_text() returns text
language sql stable security definer set search_path = app as $$
  select case when count(*) = 0 then app.setting_text('payout_methods_text', 'Interac e-Transfer')
    when count(*) = 1 then max(l) else string_agg(l, ', ' order by o) filter (where o < count_all) || ' or ' || max(l) filter (where o = count_all) end
  from (select x ->> 'label' l, o, count(*) over () count_all from jsonb_array_elements(app.payout_methods()) with ordinality t (x, o)) q $$;

-- Site facts now carry what follows from other settings and from real sales: the payout methods line and the home stats.
create or replace function app.public_site() returns jsonb
language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_object_agg(key, value), '{}'::jsonb) || jsonb_build_object(
    'payout_methods_text', app.payout_methods_text(),
    'stats_devices_bought', greatest(app.setting_num('stats_devices_bought', 0), (select coalesce(sum(quantity), 0) from app.sale where status in ('paid_out', 'closed'))),
    'stats_sellers_paid', greatest(app.setting_num('stats_sellers_paid', 0), (select count(distinct seller_id) from app.sale where status in ('paid_out', 'closed'))))
  from app.setting where is_public $$;

create function app.sale_code() returns text language plpgsql security definer set search_path = app as $$
declare v text; a text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
begin
  loop
    select 'BB-' || string_agg(substr(a, 1 + floor(random() * length(a))::integer, 1), '') into v from generate_series(1, 6);
    exit when not exists (select 1 from app.sale where code = v);
  end loop;
  return v;
end $$;

create function app.first_name(p text) returns text language sql immutable set search_path = app as $$ select coalesce(nullif(split_part(trim(coalesce(p, '')), ' ', 1), ''), 'there') $$;
create function app.day_text(p timestamptz) returns text language sql stable set search_path = app as $$ select to_char(p at time zone 'America/Toronto', 'FMMonth FMDD') $$;

-- What an email about a sale needs. One place, so every sale email names the device and the amounts the same way.
create function app.sale_vars(s app.sale) returns jsonb
language sql stable security definer set search_path = app as $$
  select jsonb_build_object('first_name', app.first_name(coalesce((select name from app.seller where id = s.seller_id), s.contact ->> 'name')), 'sale_code', s.code, 'sale_token', s.token, 'sale_id', s.id,
    'device_name', s.title, 'offer_price', app.money(s.offer_cents), 'final_price', coalesce(app.money(coalesce(s.final_cents, s.offer_cents)), ''),
    'offer_valid_until', coalesce(app.day_text(s.expires_at), ''), 'route_label', case s.route when 'dropoff' then 'Drop it off' when 'pickup' then 'Courier pickup' else 'Mail it in (prepaid label)' end,
    'payout_time', app.setting_text('payout_time_text', ''), 'tracking', coalesce(s.label_tracking, ''), 'carrier', coalesce(s.label_carrier, ''),
    'dropoff_address', app.setting_text('dropoff_address_text', ''), 'dropoff_time', coalesce(to_char(s.dropoff_at at time zone 'America/Toronto', 'FMMonth FMDD, FMHH12:MI am'), ''),
    'reason', coalesce(s.final_offer_reason, s.return_reason, s.cancelled_reason, ''), 'return_tracking', coalesce(s.return_tracking, ''), 'return_days', app.setting_num('return_days', 7)::text) $$;
create function app.sale_email(s app.sale) returns text language sql stable security definer set search_path = app as $$
  select coalesce((select email from app.seller where id = s.seller_id and deleted_at is null), nullif(s.contact ->> 'email', '')) $$;

-- ---------------------------------------------------------------- offers (Sales and Admin, through the door)
-- Make the one offer for a request, as a draft. The price is the frozen quote while it is valid, else the table price.
create function app.offer_create(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
declare l app.lead; q app.quote; m app.device_model; v_unit integer; v_qty integer; v_id uuid; v_table integer; v_cond text; v_storage text; i integer; v_bonus integer := 0; v_choices jsonb := '{}'::jsonb;
begin
  select * into l from app.lead where id = (p ->> 'lead_id')::uuid for update;
  if l.id is null then raise exception 'That lead was not found.' using errcode = 'P0001'; end if;
  if l.kind = 'bulk' then raise exception 'A bulk enquiry becomes a bulk deal, not a single offer.' using errcode = 'P0001'; end if;
  if exists (select 1 from app.sale where lead_id = l.id) then raise exception 'This request already has its offer. Open it to change or reopen it.' using errcode = 'P0001'; end if;
  if l.quote_id is not null then select * into q from app.quote where id = l.quote_id; end if;
  select * into m from app.device_model where slug = coalesce(nullif(p ->> 'model', ''), l.device ->> 'model') or (q.id is not null and id = q.model_id) order by (q.id is not null and id = q.model_id) desc limit 1;
  if m.id is null then raise exception 'Choose the model from the price table. Add the model first if it is new.' using errcode = 'P0001'; end if;
  v_cond := coalesce(nullif(p ->> 'condition', ''), q.condition, l.device ->> 'condition');
  v_storage := upper(coalesce(nullif(p ->> 'storage', ''), q.storage, l.device ->> 'storage'));
  if v_cond is null or not exists (select 1 from app.condition_grade where id = v_cond) then raise exception 'Condition is required.' using errcode = 'P0001'; end if;
  v_qty := least(greatest(coalesce((p ->> 'quantity')::integer, q.quantity, 1), 1), 9);
  select pc.price_cents into v_table from app.price_current(m.id, v_storage, v_cond) pc;
  v_unit := coalesce((p ->> 'unit_cents')::integer, case when q.id is not null and q.valid_until > now() and q.model_id = m.id and q.condition = v_cond and q.storage = v_storage then q.unit_price_cents end, v_table);
  if v_unit is null then raise exception 'There is no current price for this model, storage and condition. Enter the price to offer.' using errcode = 'P0001'; end if;
  if v_unit <= 0 or v_unit > 1000000 then raise exception 'The price must be above zero and at most $10,000 a device.' using errcode = 'P0001'; end if;
  if app.role_now() <> 'admin' and v_unit > coalesce(greatest(v_table, case when q.valid_until > now() then q.unit_price_cents end), 0) * (1 + app.setting_num('offer_adjust_max_pct', 10) / 100.0) then
    raise exception 'That is above the price table by more than the allowed margin. Ask an Admin to make this offer.' using errcode = 'P0001';
  end if;
  if coalesce((p ->> 'box')::boolean, false) then v_bonus := v_bonus + app.setting_num('bonus_box_cents', 0)::integer; v_choices := v_choices || '{"box": true}'; end if;
  if coalesce((p ->> 'charger')::boolean, false) then v_bonus := v_bonus + app.setting_num('bonus_charger_cents', 0)::integer; v_choices := v_choices || '{"charger": true}'; end if;
  insert into app.sale (code, lead_id, quote_id, title, quantity, bonus_cents, offer_cents, route, choices, contact, owner_id, created_by)
  values (app.sale_code(), l.id, q.id, m.name || coalesce(', ' || v_storage, '') || case when v_qty > 1 then ' (' || v_qty || ')' else '' end, v_qty, v_bonus * v_qty, (v_unit + v_bonus) * v_qty,
    coalesce(nullif(p ->> 'route', ''), nullif(l.device ->> 'route', ''), 'mail'), v_choices, jsonb_strip_nulls(jsonb_build_object('name', l.name, 'email', l.email, 'phone', l.phone)), coalesce(l.owner_id, app.staff_now()), app.staff_now())
  returning id into v_id;
  for i in 1..v_qty loop
    insert into app.sale_device (sale_id, n, model_id, model_name, storage, quoted_condition, carrier_locked, unit_cents)
    values (v_id, i, m.id, m.name, v_storage, v_cond, coalesce((p ->> 'carrier_locked')::boolean, q.carrier_locked, false), v_unit);
  end loop;
  update app.lead set owner_id = coalesce(owner_id, app.staff_now()), claimed_at = coalesce(claimed_at, now()), updated_at = now() where id = l.id;
  perform app.live_bump(array['sales', 'leads']);
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;

-- Send the offer (also: reopen an expired or declined one with a fresh last day).
create function app.offer_send(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
declare s app.sale; v_days integer := greatest(app.setting_num('offer_valid_days', 7)::integer, 1);
begin
  select * into s from app.sale where id = (p ->> 'id')::uuid for update;
  if s.id is null then raise exception 'That sale was not found.' using errcode = 'P0001'; end if;
  if s.status not in ('requested', 'expired', 'declined') then raise exception 'This offer has already been sent.' using errcode = 'P0001'; end if;
  if app.sale_email(s) is null then raise exception 'This seller has no email address. Add one, or accept the offer for them by phone.' using errcode = 'P0001'; end if;
  update app.sale set status = 'offered', offered_at = now(), expires_at = now() + make_interval(days => v_days), reminded_at = null where id = s.id returning * into s;
  update app.lead set status = 'quoted', next_step = 'Offer sent: follow up before it expires', first_reply_at = coalesce(first_reply_at, now()), last_contact_at = now(), updated_at = now() where id = s.lead_id and status not in ('won');
  update app.todo set done_at = now() where source = 'lead_unanswered:' || s.lead_id and done_at is null;
  perform app.notify('offer_ready', app.sale_email(s), app.sale_vars(s), 'offer-ready:' || s.id || ':' || s.expires_at::date);
  perform app.emit('sale.offered', 'sale', s.id::text, jsonb_build_object('cents', s.offer_cents), 'Offer sent: ' || s.title, '/staff/sales/' || s.id);
  perform app.live_bump(array['sales', 'leads', 'todos']);
  return jsonb_build_object('ok', true);
end $$;

create function app.offer_withdraw(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
declare s app.sale;
begin
  if nullif(trim(p ->> 'reason'), '') is null then raise exception 'Reason is required.' using errcode = 'P0001'; end if;
  select * into s from app.sale where id = (p ->> 'id')::uuid for update;
  if s.id is null then raise exception 'That sale was not found.' using errcode = 'P0001'; end if;
  if s.status not in ('requested', 'offered', 'accepted', 'label_sent', 'dropoff_booked') then raise exception 'The device is already with us, so this sale cannot be cancelled. Use a return instead.' using errcode = 'P0001'; end if;
  update app.sale set status = 'cancelled', cancelled_reason = left(trim(p ->> 'reason'), 300), closed_at = now() where id = s.id returning * into s;
  if s.offered_at is not null then perform app.notify('offer_withdrawn', app.sale_email(s), app.sale_vars(s), 'offer-withdrawn:' || s.id); end if;
  update app.payout set status = 'void' where sale_id = s.id and status in ('due', 'ready', 'approved');
  perform app.emit('sale.cancelled', 'sale', s.id::text, '{}'::jsonb, 'Sale cancelled: ' || s.title, '/staff/sales/' || s.id);
  perform app.live_bump(array['sales']);
  return jsonb_build_object('ok', true);
end $$;

-- The bill of sale wording for one sale, filled in.
create function app.bill_of_sale_text(s app.sale, p_name text, p_address text, p_method text) returns text
language sql stable security definer set search_path = app as $$
  select replace(replace(replace(replace(replace(replace(replace(trim(t.body_md),
    '{{sale_code}}', s.code), '{{date}}', to_char(now() at time zone 'America/Toronto', 'FMMonth FMDD, YYYY')), '{{seller_name}}', p_name), '{{seller_address}}', p_address),
    '{{devices}}', (select string_agg(d.model_name || coalesce(' ' || d.storage, '') || ' (' || g.label || ')', '; ' order by d.n) from app.sale_device d join app.condition_grade g on g.id = d.quoted_condition where d.sale_id = s.id)),
    '{{offer_price}}', app.money(s.offer_cents)), '{{payout_method}}', p_method)
  from (select body_md from app.legal_text where code = case s.kind when 'bulk' then 'bulk_agreement' else 'bill_of_sale' end order by (status = 'approved') desc, version desc limit 1) t $$;

-- The seller record for an email address, made when missing. Never overwrites a name or a verified ID.
create function app.seller_for(p_email text, p_name text, p_phone text) returns uuid
language plpgsql security definer set search_path = app as $$
declare v uuid; v_email text := lower(trim(p_email));
begin
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]{2,}$' then raise exception 'A valid email address is required.' using errcode = 'P0001'; end if;
  insert into app.seller (email, name, phone) values (v_email, nullif(trim(p_name), ''), nullif(trim(p_phone), ''))
  on conflict (email) do update set name = coalesce(app.seller.name, excluded.name), phone = coalesce(app.seller.phone, excluded.phone), deleted_at = null
  returning id into v;
  return v;
end $$;

-- Accept and sign on one page. Called for the seller (private link or account) and by staff for a walk-in.
-- p: sale id; name, address { line1, city, province, postal }, payout_method, payout_detail, declares { owner, not_stolen, signed_out, truthful }, ip_key, ua
create function app.sale_accept(p_sale uuid, p jsonb, p_by text) returns jsonb
language plpgsql security definer set search_path = app as $$
declare s app.sale; v_name text := nullif(trim(p ->> 'name'), ''); a jsonb := coalesce(p -> 'address', '{}'::jsonb); v_method text := p ->> 'payout_method'; v_detail text := nullif(trim(p ->> 'payout_detail'), '');
  v_label text; v_addr text; v_body text; v_seller uuid; v_email text; v_new boolean := false; v_raw text;
begin
  select * into s from app.sale where id = p_sale for update;
  if s.id is null then raise exception 'That offer was not found.' using errcode = 'P0001'; end if;
  if s.status = 'accepted' and not exists (select 1 from app.agreement where sale_id = s.id) then null; -- accepted by phone, now signing
  elsif s.status = 'expired' then raise exception 'This offer has passed its last day. Ask us to reopen it, or get a new quote.' using errcode = 'P0001';
  elsif s.status not in ('offered', 'requested') then raise exception 'This offer has already been answered.' using errcode = 'P0001';
  elsif s.status = 'offered' and s.expires_at < now() then raise exception 'This offer has passed its last day. Ask us to reopen it, or get a new quote.' using errcode = 'P0001';
  end if;
  if v_name is null or length(v_name) < 3 or position(' ' in v_name) = 0 then raise exception 'Type your full legal name to sign.' using errcode = 'P0001'; end if;
  if nullif(trim(a ->> 'line1'), '') is null or nullif(trim(a ->> 'city'), '') is null or nullif(trim(a ->> 'province'), '') is null or upper(replace(coalesce(a ->> 'postal', ''), ' ', '')) !~ '^[A-Z][0-9][A-Z][0-9][A-Z][0-9]$' then
    raise exception 'Your street address, city, province and postal code are required.' using errcode = 'P0001';
  end if;
  select x ->> 'label' into v_label from jsonb_array_elements(app.payout_methods()) x where x ->> 'id' = v_method;
  if v_label is null then raise exception 'Choose how you want to be paid.' using errcode = 'P0001'; end if;
  if v_method = 'cash' and coalesce(nullif(p ->> 'route', ''), s.route) <> 'dropoff' then raise exception 'Cash is paid at drop-off only. Choose drop-off, or another way to be paid.' using errcode = 'P0001'; end if;
  if v_method = 'etransfer' and coalesce(v_detail, '') !~ '^[^@\s]+@[^@\s]+\.[^@\s]{2,}$' then raise exception 'The email address for your e-Transfer is required.' using errcode = 'P0001'; end if;
  if v_method = 'crypto' and length(coalesce(v_detail, '')) not between 20 and 160 then raise exception 'Your wallet address and its network are required.' using errcode = 'P0001'; end if;
  if not (coalesce((p #>> '{declares,owner}')::boolean, false) and coalesce((p #>> '{declares,not_stolen}')::boolean, false) and coalesce((p #>> '{declares,signed_out}')::boolean, false) and coalesce((p #>> '{declares,truthful}')::boolean, false)) then
    raise exception 'Tick each of the four declarations to sign.' using errcode = 'P0001';
  end if;
  v_email := coalesce(nullif(lower(trim(p ->> 'email')), ''), app.sale_email(s));
  if v_email is null then raise exception 'An email address is required for the signed copy.' using errcode = 'P0001'; end if;
  v_new := not exists (select 1 from app.seller where email = v_email);
  v_seller := app.seller_for(v_email, v_name, s.contact ->> 'phone');
  v_addr := concat_ws(', ', trim(a ->> 'line1'), nullif(trim(a ->> 'line2'), ''), trim(a ->> 'city'), upper(trim(a ->> 'province')), upper(trim(a ->> 'postal')));
  update app.seller set name = v_name, address = jsonb_build_object('line1', trim(a ->> 'line1'), 'line2', nullif(trim(a ->> 'line2'), ''), 'city', trim(a ->> 'city'), 'province', upper(trim(a ->> 'province')), 'postal', upper(trim(a ->> 'postal'))),
    payout_method = v_method, payout_detail = case v_method when 'cheque' then v_addr when 'cash' then null else v_detail end,
    terms_version = (select max(version) from app.legal_text where code = 'terms') where id = v_seller;
  if nullif(p ->> 'route', '') in ('mail', 'dropoff') then update app.sale set route = p ->> 'route' where id = s.id; end if;
  update app.sale set seller_id = v_seller where id = s.id returning * into s;
  v_body := app.bill_of_sale_text(s, v_name, v_addr, v_label);
  insert into app.agreement (sale_id, template_version, body, sha256, signer_name, signer_email, declarations, signer_ip_key, signer_ua)
  values (s.id, (select version from app.legal_text where code = 'bill_of_sale' order by (status = 'approved') desc, version desc limit 1), v_body, encode(sha256(convert_to(v_body, 'UTF8')), 'hex'),
    v_name, v_email, p -> 'declares', left(p ->> 'ip_key', 64), left(p ->> 'ua', 200));
  perform set_config('app.actor', p_by, true);
  if s.status <> 'accepted' then update app.sale set status = 'accepted', accepted_at = now(), accepted_by = p_by where id = s.id returning * into s; end if;
  update app.lead set status = 'won', closed_at = now(), outcome_reason = 'Offer accepted', next_step = null, updated_at = now() where id = s.lead_id;
  perform app.notify('bill_of_sale_signed', v_email, app.sale_vars(s) || jsonb_build_object('signed_at', to_char(now() at time zone 'America/Toronto', 'FMMonth FMDD, YYYY at FMHH12:MI am')), 'bos-signed:' || s.id);
  if v_new or not exists (select 1 from app.seller where id = v_seller and password_hash is not null) then
    v_raw := app.seller_link_new(v_seller, 'set_password', interval '7 days');
    perform app.notify('seller_account_created', v_email, jsonb_build_object('first_name', app.first_name(v_name), 'link_token', v_raw), 'seller-created:' || v_seller);
  end if;
  if app.setting_bool('id_check_required', true) and not exists (select 1 from app.seller where id = v_seller and id_verified_until > now()) then
    perform app.notify('seller_identity_needed', v_email, app.sale_vars(s), 'id-needed:' || s.id);
  end if;
  perform app.notify_staff('staff_offer_accepted', array['sales', 'intake'], app.sale_vars(s), 'Offer accepted: ' || s.title, '/staff/sales/' || s.id, 'normal', 'offer-accepted:' || s.id);
  insert into app.todo (title, due, priority, source, kind, role, url) values (case s.route when 'dropoff' then 'Book the drop-off for ' else 'Send the prepaid label for ' end || s.code, (now() at time zone 'America/Toronto')::date, 1, 'sale_route:' || s.id, 'sale', 'intake', '/staff/sales/' || s.id);
  perform app.emit('sale.accepted', 'sale', s.id::text, jsonb_build_object('by', p_by), 'Offer accepted and bill of sale signed: ' || s.title, '/staff/sales/' || s.id);
  perform app.live_bump(array['sales', 'leads', 'todos']);
  return jsonb_build_object('ok', true, 'id', s.id, 'token', s.token, 'seller_id', v_seller);
end $$;

-- Staff accept for the seller (agreed by phone). The seller then signs from the emailed link; nothing is paid before that.
create function app.offer_accept_staff(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
declare s app.sale;
begin
  select * into s from app.sale where id = (p ->> 'id')::uuid for update;
  if s.id is null then raise exception 'That sale was not found.' using errcode = 'P0001'; end if;
  if s.status not in ('requested', 'offered') then raise exception 'This offer has already been answered.' using errcode = 'P0001'; end if;
  if app.sale_email(s) is null then raise exception 'Add the seller''s email address first: the bill of sale is signed from an emailed link.' using errcode = 'P0001'; end if;
  update app.sale set status = 'accepted', accepted_at = now(), accepted_by = app.staff_now()::text where id = s.id returning * into s;
  update app.lead set status = 'won', closed_at = now(), outcome_reason = 'Offer accepted by phone', next_step = null, updated_at = now() where id = s.lead_id;
  perform app.notify('bill_of_sale_ready', app.sale_email(s), app.sale_vars(s), 'bos-ready:' || s.id);
  perform app.emit('sale.accepted', 'sale', s.id::text, jsonb_build_object('by', 'staff'), 'Offer accepted for the seller: ' || s.title, '/staff/sales/' || s.id);
  perform app.live_bump(array['sales', 'leads']);
  return jsonb_build_object('ok', true);
end $$;

create function app.sale_decline(p_sale uuid, p_reason text) returns jsonb
language plpgsql security definer set search_path = app as $$
declare s app.sale;
begin
  select * into s from app.sale where id = p_sale for update;
  if s.id is null or s.status <> 'offered' then raise exception 'This offer has already been answered.' using errcode = 'P0001'; end if;
  perform set_config('app.actor', 'seller', true);
  update app.sale set status = 'declined', cancelled_reason = left(nullif(trim(p_reason), ''), 300) where id = s.id;
  update app.lead set status = 'lost', closed_at = now(), outcome_reason = coalesce('Offer declined: ' || nullif(trim(p_reason), ''), 'Offer declined'), updated_at = now() where id = s.lead_id;
  perform app.notify_staff('staff_offer_declined', array['sales'], app.sale_vars(s) || jsonb_build_object('reason', coalesce(nullif(trim(p_reason), ''), 'No reason given')), 'Offer declined: ' || s.title, '/staff/sales/' || s.id, 'normal', 'offer-declined:' || s.id);
  perform app.live_bump(array['sales', 'leads']);
  return jsonb_build_object('ok', true);
end $$;

-- Accept now: a seller with a valid quote takes it at once from their request page. It makes the offer and opens the
-- signing page; no staff reply is needed.
create function app.accept_now(p_lead_token text) returns jsonb
language plpgsql security definer set search_path = app as $$
declare l app.lead; q app.quote; m app.device_model; v_id uuid; v_token text; i integer;
begin
  select * into l from app.lead where token = p_lead_token and length(p_lead_token) >= 32 for update;
  if l.id is null then raise exception 'That request was not found.' using errcode = 'P0001'; end if;
  select id, token into v_id, v_token from app.sale where lead_id = l.id;
  if v_id is not null then return jsonb_build_object('ok', true, 'token', v_token); end if;
  if not app.setting_bool('accept_now_enabled', true) then raise exception 'We will send your offer by email shortly.' using errcode = 'P0001'; end if;
  select * into q from app.quote where id = l.quote_id;
  if q.id is null or q.valid_until < now() or l.kind <> 'sell' or q.quantity > 9 then raise exception 'This quote can no longer be accepted online. Get a new quote, or wait for our offer.' using errcode = 'P0001'; end if;
  if l.email is null then raise exception 'An email address is required to accept online.' using errcode = 'P0001'; end if;
  select * into m from app.device_model where id = q.model_id;
  insert into app.sale (code, lead_id, quote_id, title, quantity, offer_cents, route, contact, owner_id, status, offered_at, expires_at)
  values (app.sale_code(), l.id, q.id, m.name || ', ' || q.storage || case when q.quantity > 1 then ' (' || q.quantity || ')' else '' end, q.quantity, q.unit_price_cents * q.quantity, coalesce(nullif(l.device ->> 'route', ''), 'mail'),
    jsonb_strip_nulls(jsonb_build_object('name', l.name, 'email', l.email, 'phone', l.phone)), l.owner_id, 'offered', now(), q.valid_until)
  returning id, token into v_id, v_token;
  for i in 1..q.quantity loop
    insert into app.sale_device (sale_id, n, model_id, model_name, storage, quoted_condition, carrier_locked, unit_cents) values (v_id, i, m.id, m.name, q.storage, q.condition, q.carrier_locked, q.unit_price_cents);
  end loop;
  update app.lead set status = 'quoted', first_reply_at = coalesce(first_reply_at, now()), next_step = 'Seller is signing online', updated_at = now() where id = l.id;
  update app.todo set done_at = now() where source = 'lead_unanswered:' || l.id and done_at is null;
  perform app.emit('sale.offered', 'sale', v_id::text, jsonb_build_object('accept_now', true), 'A seller took their quote online: ' || m.name, '/staff/sales/' || v_id);
  perform app.live_bump(array['sales', 'leads', 'todos']);
  return jsonb_build_object('ok', true, 'token', v_token);
end $$;

-- A walk-in sale: the seller is at the counter. Makes the sale already accepted; the seller signs on the staff screen.
create function app.sale_walk_in(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
declare m app.device_model; v_unit integer; v_table integer; v_id uuid; v_storage text := upper(p ->> 'storage'); v_email text := nullif(lower(trim(p ->> 'email')), '');
begin
  select * into m from app.device_model where slug = p ->> 'model';
  if m.id is null then raise exception 'Choose the model from the price table.' using errcode = 'P0001'; end if;
  if not exists (select 1 from app.condition_grade where id = p ->> 'condition') then raise exception 'Condition is required.' using errcode = 'P0001'; end if;
  if v_email is null or nullif(trim(p ->> 'name'), '') is null then raise exception 'The seller''s name and email address are required.' using errcode = 'P0001'; end if;
  select pc.price_cents into v_table from app.price_current(m.id, v_storage, p ->> 'condition') pc;
  v_unit := coalesce((p ->> 'unit_cents')::integer, v_table);
  if v_unit is null or v_unit <= 0 or v_unit > 1000000 then raise exception 'There is no current price for this device. Enter the price to offer.' using errcode = 'P0001'; end if;
  if app.role_now() <> 'admin' and v_unit > coalesce(v_table, 0) * (1 + app.setting_num('offer_adjust_max_pct', 10) / 100.0) then raise exception 'That is above the price table by more than the allowed margin. Ask an Admin to make this offer.' using errcode = 'P0001'; end if;
  insert into app.sale (code, kind, title, offer_cents, route, contact, owner_id, created_by, status, offered_at, expires_at)
  values (app.sale_code(), 'walk_in', m.name || coalesce(', ' || v_storage, ''), v_unit, 'dropoff', jsonb_strip_nulls(jsonb_build_object('name', trim(p ->> 'name'), 'email', v_email, 'phone', nullif(trim(p ->> 'phone'), ''))),
    app.staff_now(), app.staff_now(), 'offered', now(), now() + interval '1 day') returning id into v_id;
  insert into app.sale_device (sale_id, n, model_id, model_name, storage, quoted_condition, unit_cents) values (v_id, 1, m.id, m.name, v_storage, p ->> 'condition', v_unit);
  perform app.emit('sale.walk_in', 'sale', v_id::text, '{}'::jsonb, 'Walk-in sale started: ' || m.name, '/staff/sales/' || v_id);
  perform app.live_bump(array['sales']);
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;

-- ---------------------------------------------------------------- notes and messages
create function app.sale_note_add(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
begin
  if coalesce(length(trim(p ->> 'body')), 0) = 0 and coalesce(length(trim(p ->> 'note')), 0) = 0 then raise exception 'Note is required.' using errcode = 'P0001'; end if;
  insert into app.sale_note (sale_id, body, author) values ((p ->> 'id')::uuid, left(trim(coalesce(nullif(trim(p ->> 'body'), ''), p ->> 'note')), 2000), app.staff_now());
  perform app.live_bump(array['sales']);
  return jsonb_build_object('ok', true);
exception when foreign_key_violation then raise exception 'That sale was not found.' using errcode = 'P0001';
end $$;
-- Staff write to the seller from the sale page: saved on the sale and emailed in the brand theme.
create function app.sale_message_send(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
declare s app.sale; v_id uuid;
begin
  select * into s from app.sale where id = (p ->> 'id')::uuid;
  if s.id is null then raise exception 'That sale was not found.' using errcode = 'P0001'; end if;
  if coalesce(length(trim(p ->> 'body')), 0) < 2 then raise exception 'Message is required.' using errcode = 'P0001'; end if;
  if app.sale_email(s) is null then raise exception 'This seller has no email address.' using errcode = 'P0001'; end if;
  insert into app.sale_message (sale_id, sender, staff_id, body) values (s.id, 'staff', app.staff_now(), left(trim(p ->> 'body'), 4000)) returning id into v_id;
  perform app.notify('seller_staff_message', app.sale_email(s), app.sale_vars(s) || jsonb_build_object('message', left(trim(p ->> 'body'), 4000), 'staff_first_name', app.first_name((select name from app.staff where id = app.staff_now()))), 'sale-msg:' || v_id);
  perform app.live_bump(array['sales']);
  return jsonb_build_object('ok', true);
end $$;
create function app.sale_message_from_seller(p_sale uuid, p_body text) returns jsonb
language plpgsql security definer set search_path = app as $$
declare s app.sale; v_id uuid;
begin
  select * into s from app.sale where id = p_sale;
  if s.id is null then raise exception 'That sale was not found.' using errcode = 'P0001'; end if;
  if coalesce(length(trim(p_body)), 0) < 2 then raise exception 'Message is required.' using errcode = 'P0001'; end if;
  if (select count(*) from app.sale_message where sale_id = s.id and sender = 'seller' and at > now() - interval '1 hour') >= 10 then raise exception 'That is a lot of messages in an hour. Call us if it is urgent.' using errcode = 'P0001'; end if;
  insert into app.sale_message (sale_id, sender, body) values (s.id, 'seller', left(trim(p_body), 4000)) returning id into v_id;
  perform app.notify_staff('staff_seller_message', array['sales'], app.sale_vars(s), 'A seller wrote about ' || s.code, '/staff/sales/' || s.id, 'normal', 'seller-msg:' || v_id);
  insert into app.todo (title, due, priority, source, kind, role, url, assignee) values ('Answer the seller on ' || s.code, (now() at time zone 'America/Toronto')::date, 1, 'sale_message:' || s.id, 'sale', 'sales', '/staff/sales/' || s.id, s.owner_id)
  on conflict do nothing;
  perform app.live_bump(array['sales', 'todos']);
  return jsonb_build_object('ok', true);
end $$;

-- ---------------------------------------------------------------- seller sign-in (the server hashes passwords and tokens)
create function app.token_hash(p text) returns text language sql immutable set search_path = app as $$ select encode(sha256(convert_to(p, 'UTF8')), 'hex') $$;
create function app.seller_link_new(p_seller uuid, p_purpose text, p_ttl interval) returns text
language plpgsql security definer set search_path = app as $$
declare v text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  delete from app.seller_link where seller_id = p_seller and purpose = p_purpose and used_at is null;
  insert into app.seller_link (token_hash, seller_id, purpose, expires_at) values (app.token_hash(v), p_seller, p_purpose, now() + p_ttl);
  return v;
end $$;
-- "Email me a sign-in link" and "I forgot my password". Says nothing about whether the address has an account.
create function app.seller_link_request(p_email text, p_purpose text) returns void
language plpgsql security definer set search_path = app as $$
declare v_id uuid; v_name text;
begin
  if p_purpose not in ('sign_in', 'reset') then return; end if;
  select id, name into v_id, v_name from app.seller where email = lower(trim(p_email)) and deleted_at is null;
  if v_id is null then return; end if;
  perform app.notify(case p_purpose when 'reset' then 'account_password_reset' else 'account_sign_in_link' end, lower(trim(p_email)),
    jsonb_build_object('first_name', app.first_name(v_name), 'link_token', app.seller_link_new(v_id, p_purpose, interval '30 minutes'), 'request_token', ''), null);
end $$;
create function app.seller_link_use(p_token text, p_purpose text) returns uuid
language plpgsql security definer set search_path = app as $$
declare v uuid;
begin
  update app.seller_link set used_at = now() where token_hash = app.token_hash(p_token) and purpose = p_purpose and used_at is null and expires_at > now() returning seller_id into v;
  if v is not null then update app.seller set email_verified_at = coalesce(email_verified_at, now()) where id = v; end if;
  return v;
end $$;
create function app.seller_link_peek(p_token text, p_purpose text) returns boolean language sql stable security definer set search_path = app as $$
  select exists (select 1 from app.seller_link where token_hash = app.token_hash(p_token) and purpose = p_purpose and used_at is null and expires_at > now()) $$;
create function app.seller_auth(p_email text) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object('id', id, 'password_hash', password_hash) from app.seller where email = lower(trim(p_email)) and deleted_at is null $$;
create function app.seller_password_set(p_seller uuid, p_hash text, p_notice boolean) returns void
language plpgsql security definer set search_path = app as $$
declare s app.seller;
begin
  update app.seller set password_hash = p_hash where id = p_seller and deleted_at is null returning * into s;
  if s.id is null then raise exception 'That account was not found.' using errcode = 'P0001'; end if;
  delete from app.seller_session where seller_id = p_seller;
  if p_notice then perform app.notify('account_security_notice', s.email, jsonb_build_object('first_name', app.first_name(s.name), 'what', 'Your password was changed'), null); end if;
end $$;
create function app.seller_session_open(p_seller uuid, p_token_hash text, p_ua text) returns void
language plpgsql security definer set search_path = app as $$
begin
  insert into app.seller_session (token_hash, seller_id, expires_at, ua) values (p_token_hash, p_seller, now() + make_interval(days => greatest(app.setting_num('seller_session_days', 30)::integer, 1)), left(p_ua, 200));
  update app.seller set last_sign_in_at = now() where id = p_seller;
end $$;
create function app.seller_session_get(p_token_hash text) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object('id', s.id, 'email', s.email, 'name', s.name, 'first_name', app.first_name(s.name), 'has_password', s.password_hash is not null,
    'terms_due', coalesce(s.terms_version, 0) < coalesce((select max(version) from app.legal_text where code = 'terms' and status = 'approved'), 0))
  from app.seller_session x join app.seller s on s.id = x.seller_id where x.token_hash = p_token_hash and x.expires_at > now() and s.deleted_at is null $$;
create function app.seller_session_close(p_token_hash text) returns void language sql security definer set search_path = app as $$
  delete from app.seller_session where token_hash = p_token_hash $$;

do $$
declare t text;
begin
  foreach t in array array['seller', 'seller_session', 'seller_link', 'sale', 'sale_device', 'sale_flow', 'sale_history', 'sale_note', 'sale_message', 'agreement'] loop
    execute format('alter table app.%I enable row level security', t);
    execute format('revoke all on app.%I from public, anon, authenticated', t);
  end loop;
end $$;
update app.schema_marker set version = 14, applied_at = now();
