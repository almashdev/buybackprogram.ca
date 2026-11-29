-- BuyBack 0008: the price table, the estimator's quote and the price screen. New for BuyBack (not in the CarmaCars
-- inventory); the quote follows CarmaCars 0003_pricing (a price is frozen when it is shown) and the Earnings calculator row.
-- Seed: the models and base prices of the existing estimator, with its condition and storage multipliers applied once
-- and rounded to the nearest $5, so day one gives the same numbers. After this, the table is the only source.

create table app.device_type (
  id     text primary key check (id ~ '^[a-z][a-z0-9-]{1,39}$'),
  name   text not null,
  plural text not null,
  sort   integer not null default 0,
  active boolean not null default true
);
create table app.device_model (
  id         uuid primary key default gen_random_uuid(),
  type_id    text not null references app.device_type (id),
  slug       text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,79}$'),
  name       text not null,
  brand      text,
  sort       integer not null default 0,
  active     boolean not null default true,
  synonyms   text[] not null default '{}',
  created_at timestamptz not null default now()
);
create index device_model_type on app.device_model (type_id, sort);
create table app.condition_grade (
  id         text primary key check (id in ('like-new', 'good', 'fair', 'broken')),
  label      text not null,
  sort       integer not null,
  summary    text not null,
  checklist  jsonb not null
);
create table app.device_price (
  id          uuid primary key default gen_random_uuid(),
  model_id    uuid not null references app.device_model (id) on delete cascade,
  storage     text not null check (storage ~ '^[0-9]{1,4}(GB|TB)$'),
  condition   text not null references app.condition_grade (id),
  price_cents integer not null check (price_cents > 0 and price_cents % 100 = 0),
  set_on      date not null default current_date,
  set_by      uuid references app.staff (id) on delete set null,
  active      boolean not null default true,
  unique (model_id, storage, condition)
);
create index device_price_condition on app.device_price (condition);
create index device_price_set_by on app.device_price (set_by);
-- Every price a row ever had (the worth pages show the last 90 days from our own offers).
create table app.device_price_history (
  id          bigint generated always as identity primary key,
  price_id    uuid not null references app.device_price (id) on delete cascade,
  price_cents integer not null,
  active      boolean not null,
  at          timestamptz not null default now(),
  by_staff    uuid references app.staff (id) on delete set null
);
create index device_price_history_price on app.device_price_history (price_id, at desc);
create index device_price_history_by on app.device_price_history (by_staff);
create function app.device_price_log() returns trigger language plpgsql security definer set search_path = app as $$
begin
  if tg_op = 'INSERT' or new.price_cents is distinct from old.price_cents or new.active is distinct from old.active then
    insert into app.device_price_history (price_id, price_cents, active, by_staff) values (new.id, new.price_cents, new.active, new.set_by);
  end if;
  return new;
end $$;
create trigger device_price_log after insert or update on app.device_price for each row execute function app.device_price_log();

-- A quote: the price shown to a visitor, frozen at that moment, held until valid_until.
create table app.quote (
  id               uuid primary key default gen_random_uuid(),
  created_at       timestamptz not null default now(),
  visitor          text,
  model_id         uuid not null references app.device_model (id),
  storage          text not null,
  condition        text not null references app.condition_grade (id),
  carrier_locked   boolean not null default false,
  quantity         integer not null default 1 check (quantity between 1 and 9999),
  unit_price_cents integer not null check (unit_price_cents > 0),
  price_set_on     date not null,
  valid_until      timestamptz not null
);
create index quote_model on app.quote (model_id);
create index quote_condition on app.quote (condition);
create index quote_created on app.quote (created_at desc);

insert into app.setting (key, value, label, grp, is_public) values
  ('carrier_locked_multiplier', '0.90', 'Price multiplier for a carrier-locked device', 'pricing', false),
  ('quote_valid_days', '7', 'Days a quote is held', 'pricing', true),
  ('price_max_age_days', '14', 'Days before an unreviewed price is shown as "ask us"', 'pricing', false),
  ('bulk_threshold', '10', 'Devices from which the estimator sends to the bulk form', 'pricing', true),
  ('quote_round_dollars', '5', 'Quotes are rounded to this many dollars', 'pricing', false);

insert into app.device_type (id, name, plural, sort) values
  ('iphone', 'iPhone', 'iPhones', 1), ('ipad', 'iPad', 'iPads', 2), ('macbook', 'MacBook', 'MacBooks', 3),
  ('samsung-galaxy', 'Samsung', 'Samsung Galaxy phones', 4), ('google-pixel', 'Google Pixel', 'Google Pixel phones', 5), ('other-android', 'Other Android', 'other Android phones', 6);

insert into app.condition_grade (id, label, sort, summary, checklist) values
  ('like-new', 'Like new', 1, 'Looks and works like a new device.', '["Screen: no scratches you can see or feel", "Body: no dents, chips or scuffs", "Battery: health 85% or more, holds a normal day of use", "Everything works: cameras, buttons, speakers, charging, Face ID or Touch ID", "Signed out of iCloud or Google, Find My and activation lock off"]'),
  ('good', 'Good', 2, 'Light signs of use, fully working.', '["Screen: light scratches only, no cracks", "Body: light scuffs or small marks, no dents", "Battery: health 80% or more", "Everything works: cameras, buttons, speakers, charging", "Signed out of iCloud or Google, Find My and activation lock off"]'),
  ('fair', 'Fair', 3, 'Clear wear, still fully working.', '["Screen: visible scratches, no cracks, no dead spots", "Body: scuffs, dents or worn corners", "Battery: health under 80% or drains quickly", "Everything works: it turns on, charges and makes calls or connects", "Signed out of iCloud or Google, Find My and activation lock off"]'),
  ('broken', 'Broken or cracked', 4, 'Cracked, damaged or not fully working.', '["Screen or back glass: cracked or chipped", "Body: bent or badly damaged", "Something does not work: camera, button, speaker, charging, or it does not turn on", "Water damage counts as broken", "Signed out of iCloud or Google, Find My and activation lock off (a locked device cannot be bought)"]');

with seed (type_id, slug, name, brand, sort, base, active) as (values
  ('iphone', 'iphone-16-pro-max', 'iPhone 16 Pro Max', 'Apple', 1, 950, true),
  ('iphone', 'iphone-16-pro', 'iPhone 16 Pro', 'Apple', 2, 850, true),
  ('iphone', 'iphone-16-plus', 'iPhone 16 Plus', 'Apple', 3, 720, true),
  ('iphone', 'iphone-16', 'iPhone 16', 'Apple', 4, 650, true),
  ('iphone', 'iphone-15-pro-max', 'iPhone 15 Pro Max', 'Apple', 5, 800, true),
  ('iphone', 'iphone-15-pro', 'iPhone 15 Pro', 'Apple', 6, 700, true),
  ('iphone', 'iphone-15-plus', 'iPhone 15 Plus', 'Apple', 7, 580, true),
  ('iphone', 'iphone-15', 'iPhone 15', 'Apple', 8, 520, true),
  ('iphone', 'iphone-14-pro-max', 'iPhone 14 Pro Max', 'Apple', 9, 650, true),
  ('iphone', 'iphone-14-pro', 'iPhone 14 Pro', 'Apple', 10, 570, true),
  ('iphone', 'iphone-14-plus', 'iPhone 14 Plus', 'Apple', 11, 460, true),
  ('iphone', 'iphone-14', 'iPhone 14', 'Apple', 12, 420, true),
  ('iphone', 'iphone-13-pro-max', 'iPhone 13 Pro Max', 'Apple', 13, 520, true),
  ('iphone', 'iphone-13-pro', 'iPhone 13 Pro', 'Apple', 14, 450, true),
  ('iphone', 'iphone-13', 'iPhone 13', 'Apple', 15, 360, true),
  ('iphone', 'iphone-13-mini', 'iPhone 13 Mini', 'Apple', 16, 300, true),
  ('iphone', 'iphone-12-pro-max', 'iPhone 12 Pro Max', 'Apple', 17, 400, true),
  ('iphone', 'iphone-12-pro', 'iPhone 12 Pro', 'Apple', 18, 340, true),
  ('iphone', 'iphone-12', 'iPhone 12', 'Apple', 19, 270, true),
  ('iphone', 'iphone-12-mini', 'iPhone 12 Mini', 'Apple', 20, 230, true),
  ('iphone', 'iphone-11-pro-max', 'iPhone 11 Pro Max', 'Apple', 21, 300, true),
  ('iphone', 'iphone-11-pro', 'iPhone 11 Pro', 'Apple', 22, 260, true),
  ('iphone', 'iphone-11', 'iPhone 11', 'Apple', 23, 200, true),
  ('iphone', 'iphone-se-3rd-gen', 'iPhone SE (3rd Gen)', 'Apple', 24, 220, true),
  ('iphone', 'iphone-se-2nd-gen', 'iPhone SE (2nd Gen)', 'Apple', 25, 140, true),
  ('ipad', 'ipad-pro-13-inch-m4', 'iPad Pro 13" M4', 'Apple', 1, 900, true),
  ('ipad', 'ipad-pro-11-inch-m4', 'iPad Pro 11" M4', 'Apple', 2, 750, true),
  ('ipad', 'ipad-air-13-inch-m2', 'iPad Air 13" M2', 'Apple', 3, 650, true),
  ('ipad', 'ipad-air-11-inch-m2', 'iPad Air 11" M2', 'Apple', 4, 520, true),
  ('ipad', 'ipad-mini-7', 'iPad Mini 7', 'Apple', 5, 430, true),
  ('ipad', 'ipad-10th-gen', 'iPad 10th Gen', 'Apple', 6, 350, true),
  ('ipad', 'ipad-9th-gen', 'iPad 9th Gen', 'Apple', 7, 220, true),
  ('ipad', 'ipad-pro-12-9-inch-m2', 'iPad Pro 12.9" M2', 'Apple', 8, 800, true),
  ('ipad', 'ipad-pro-11-inch-m2', 'iPad Pro 11" M2', 'Apple', 9, 650, true),
  ('macbook', 'macbook-pro-16-inch-m4', 'MacBook Pro 16" M4', 'Apple', 1, 2000, true),
  ('macbook', 'macbook-pro-14-inch-m4', 'MacBook Pro 14" M4', 'Apple', 2, 1700, true),
  ('macbook', 'macbook-air-15-inch-m3', 'MacBook Air 15" M3', 'Apple', 3, 1100, true),
  ('macbook', 'macbook-air-13-inch-m3', 'MacBook Air 13" M3', 'Apple', 4, 900, true),
  ('macbook', 'macbook-pro-16-inch-m3', 'MacBook Pro 16" M3', 'Apple', 5, 1800, true),
  ('macbook', 'macbook-pro-14-inch-m3', 'MacBook Pro 14" M3', 'Apple', 6, 1500, true),
  ('macbook', 'macbook-air-m2', 'MacBook Air M2', 'Apple', 7, 750, true),
  ('macbook', 'macbook-pro-13-inch-m2', 'MacBook Pro 13" M2', 'Apple', 8, 700, true),
  ('macbook', 'macbook-air-m1', 'MacBook Air M1', 'Apple', 9, 600, true),
  ('macbook', 'macbook-pro-13-inch-m1', 'MacBook Pro 13" M1', 'Apple', 10, 550, true),
  ('samsung-galaxy', 'samsung-galaxy-s24-ultra', 'Samsung Galaxy S24 Ultra', 'Samsung', 1, 700, true),
  ('samsung-galaxy', 'samsung-galaxy-s24-plus', 'Samsung Galaxy S24+', 'Samsung', 2, 580, true),
  ('samsung-galaxy', 'samsung-galaxy-s24', 'Samsung Galaxy S24', 'Samsung', 3, 480, true),
  ('samsung-galaxy', 'samsung-galaxy-s23-ultra', 'Samsung Galaxy S23 Ultra', 'Samsung', 4, 570, true),
  ('samsung-galaxy', 'samsung-galaxy-s23-plus', 'Samsung Galaxy S23+', 'Samsung', 5, 460, true),
  ('samsung-galaxy', 'samsung-galaxy-s23', 'Samsung Galaxy S23', 'Samsung', 6, 380, true),
  ('samsung-galaxy', 'samsung-galaxy-s22-ultra', 'Samsung Galaxy S22 Ultra', 'Samsung', 7, 450, true),
  ('samsung-galaxy', 'samsung-galaxy-s22-plus', 'Samsung Galaxy S22+', 'Samsung', 8, 360, true),
  ('samsung-galaxy', 'samsung-galaxy-s22', 'Samsung Galaxy S22', 'Samsung', 9, 290, true),
  ('samsung-galaxy', 'samsung-galaxy-a54', 'Samsung Galaxy A54', 'Samsung', 10, 200, true),
  ('samsung-galaxy', 'samsung-galaxy-a34', 'Samsung Galaxy A34', 'Samsung', 11, 150, true),
  ('samsung-galaxy', 'samsung-galaxy-z-fold-5', 'Samsung Galaxy Z Fold 5', 'Samsung', 12, 900, true),
  ('samsung-galaxy', 'samsung-galaxy-z-flip-5', 'Samsung Galaxy Z Flip 5', 'Samsung', 13, 500, true),
  ('google-pixel', 'google-pixel-9-pro-xl', 'Google Pixel 9 Pro XL', 'Google', 1, 620, true),
  ('google-pixel', 'google-pixel-9-pro', 'Google Pixel 9 Pro', 'Google', 2, 550, true),
  ('google-pixel', 'google-pixel-9', 'Google Pixel 9', 'Google', 3, 440, true),
  ('google-pixel', 'google-pixel-8-pro', 'Google Pixel 8 Pro', 'Google', 4, 480, true),
  ('google-pixel', 'google-pixel-8', 'Google Pixel 8', 'Google', 5, 360, true),
  ('google-pixel', 'google-pixel-7-pro', 'Google Pixel 7 Pro', 'Google', 6, 360, true),
  ('google-pixel', 'google-pixel-7', 'Google Pixel 7', 'Google', 7, 270, true),
  ('google-pixel', 'google-pixel-6-pro', 'Google Pixel 6 Pro', 'Google', 8, 280, true),
  ('google-pixel', 'google-pixel-6', 'Google Pixel 6', 'Google', 9, 200, true),
  ('other-android', 'oneplus-12', 'OnePlus 12', 'OnePlus', 1, 400, true),
  ('other-android', 'oneplus-11', 'OnePlus 11', 'OnePlus', 2, 300, true),
  ('other-android', 'motorola-edge-50', 'Motorola Edge 50', 'Motorola', 3, 250, true),
  ('other-android', 'motorola-edge-40', 'Motorola Edge 40', 'Motorola', 4, 200, true),
  ('other-android', 'sony-xperia-1-vi', 'Sony Xperia 1 VI', 'Sony', 5, 500, true),
  ('other-android', 'other', 'Other', null, 6, 180, false)
), m as (
  insert into app.device_model (type_id, slug, name, brand, sort, active)
  select type_id, slug, name, brand, sort, active from seed returning id, slug
)
insert into app.device_price (model_id, storage, condition, price_cents)
select m.id, st.storage, c.condition, (round(seed.base * st.mult * c.mult / 5.0) * 5)::integer * 100
from m join seed using (slug)
cross join (values ('64GB', 0.93), ('128GB', 1.00), ('256GB', 1.08), ('512GB', 1.16), ('1TB', 1.25)) st (storage, mult)
cross join (values ('like-new', 1.00), ('good', 0.85), ('fair', 0.68), ('broken', 0.45)) c (condition, mult)
where seed.active;

-- The current price of one row, or nothing: inactive, a paused model or type, or a price older than the review window.
create function app.price_current(p_model uuid, p_storage text, p_condition text, out price_cents integer, out set_on date)
language sql stable security definer set search_path = app as $$
  select dp.price_cents, dp.set_on
  from app.device_price dp join app.device_model m on m.id = dp.model_id join app.device_type t on t.id = m.type_id
  where dp.model_id = p_model and dp.storage = p_storage and dp.condition = p_condition
    and dp.active and m.active and t.active and dp.set_on >= current_date - app.setting_num('price_max_age_days', 14)::integer $$;

-- What the estimator shows: types, models, the storages with a current price, the grading scale. One read.
create function app.catalogue() returns jsonb
language sql stable security definer set search_path = app as $$
  select jsonb_build_object(
    'types', (select jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'plural', t.plural,
        'models', (select coalesce(jsonb_agg(jsonb_build_object('slug', m.slug, 'name', m.name,
            'storages', (select coalesce(jsonb_agg(s.storage order by s.bytes), '[]'::jsonb) from (
                select dp.storage, min(case when dp.storage like '%TB' then 1024 else 1 end * regexp_replace(dp.storage, '[^0-9]', '', 'g')::integer) bytes
                from app.device_price dp where dp.model_id = m.id and dp.active and dp.set_on >= current_date - app.setting_num('price_max_age_days', 14)::integer group by dp.storage) s)
          ) order by m.sort), '[]'::jsonb) from app.device_model m where m.type_id = t.id and m.active)) order by t.sort)
      from app.device_type t where t.active),
    'conditions', (select jsonb_agg(jsonb_build_object('id', id, 'label', label, 'summary', summary, 'checklist', checklist) order by sort) from app.condition_grade),
    'bulk_threshold', app.setting_num('bulk_threshold', 10), 'quote_valid_days', app.setting_num('quote_valid_days', 7)) $$;

-- Make a quote. Unknown model, or no current price: ask_us (never a made-up number).
create function app.quote_make(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
declare
  v_model app.device_model; v_price integer; v_set date; v_unit integer; v_id uuid; v_until timestamptz;
  v_locked boolean := coalesce((p ->> 'carrier_locked')::boolean, false);
  v_qty integer := least(greatest(coalesce((p ->> 'quantity')::integer, 1), 1), 9999);
  v_round integer := greatest(app.setting_num('quote_round_dollars', 5)::integer, 1) * 100;
begin
  select * into v_model from app.device_model where slug = p ->> 'model' and active;
  if v_model.id is null then return jsonb_build_object('ask_us', true, 'reason', 'model'); end if;
  select pc.price_cents, pc.set_on into v_price, v_set from app.price_current(v_model.id, p ->> 'storage', p ->> 'condition') pc;
  if v_price is null then return jsonb_build_object('ask_us', true, 'reason', 'price', 'model_name', v_model.name); end if;
  v_unit := case when v_locked then greatest((round(v_price * app.setting_num('carrier_locked_multiplier', 0.9) / v_round) * v_round)::integer, v_round) else v_price end;
  v_until := now() + make_interval(days => greatest(app.setting_num('quote_valid_days', 7)::integer, 1));
  insert into app.quote (visitor, model_id, storage, condition, carrier_locked, quantity, unit_price_cents, price_set_on, valid_until)
  values (left(p ->> 'visitor', 64), v_model.id, p ->> 'storage', p ->> 'condition', v_locked, v_qty, v_unit, v_set, v_until) returning id into v_id;
  return jsonb_build_object('ask_us', false, 'quote_id', v_id, 'unit_price_cents', v_unit, 'quantity', v_qty, 'valid_until', v_until, 'price_set_on', v_set,
    'model', v_model.slug, 'model_name', v_model.name, 'storage', p ->> 'storage', 'condition', p ->> 'condition', 'carrier_locked', v_locked);
end $$;

create function app.quote_get(p_id uuid) returns jsonb
language sql stable security definer set search_path = app as $$
  select jsonb_build_object('quote_id', q.id, 'unit_price_cents', q.unit_price_cents, 'quantity', q.quantity, 'valid_until', q.valid_until, 'expired', q.valid_until < now(),
    'model', m.slug, 'model_name', m.name, 'storage', q.storage, 'condition', q.condition, 'condition_label', g.label, 'carrier_locked', q.carrier_locked)
  from app.quote q join app.device_model m on m.id = q.model_id join app.condition_grade g on g.id = q.condition where q.id = p_id $$;

-- The price screen (Admin and Sales, through the door).
create function app.prices_list(p jsonb) returns jsonb
language sql stable security definer set search_path = app as $$
  select jsonb_build_object(
    'max_age_days', app.setting_num('price_max_age_days', 14),
    'types', (select jsonb_agg(jsonb_build_object('id', id, 'name', name, 'active', active) order by sort) from app.device_type),
    'rows', (select coalesce(jsonb_agg(jsonb_build_object('id', dp.id, 'model', m.slug, 'model_name', m.name, 'type', m.type_id, 'model_active', m.active, 'storage', dp.storage, 'condition', dp.condition,
        'price_cents', dp.price_cents, 'set_on', dp.set_on, 'active', dp.active, 'stale', dp.set_on < current_date - app.setting_num('price_max_age_days', 14)::integer)
        order by m.sort, m.name, case when dp.storage like '%TB' then 1024 else 1 end * regexp_replace(dp.storage, '[^0-9]', '', 'g')::integer, g.sort), '[]'::jsonb)
      from app.device_price dp join app.device_model m on m.id = dp.model_id join app.condition_grade g on g.id = dp.condition
      where ((p ->> 'type') is null or m.type_id = p ->> 'type') and ((p ->> 'model') is null or m.slug = p ->> 'model'))) $$;

create function app.price_set(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
declare v_model uuid; v_cents integer := (p ->> 'price_cents')::integer; v_id uuid;
begin
  select id into v_model from app.device_model where slug = p ->> 'model';
  if v_model is null then raise exception 'That model is not in the price table.' using errcode = 'P0001'; end if;
  if v_cents is null or v_cents <= 0 or v_cents % 100 <> 0 then raise exception 'The price must be a whole number of dollars above zero.' using errcode = 'P0001'; end if;
  if v_cents > 1000000 then raise exception 'That price is above the limit of $10,000 a device.' using errcode = 'P0001'; end if;
  insert into app.device_price (model_id, storage, condition, price_cents, set_on, set_by, active)
  values (v_model, upper(p ->> 'storage'), p ->> 'condition', v_cents, current_date, app.staff_now(), coalesce((p ->> 'active')::boolean, true))
  on conflict (model_id, storage, condition) do update set price_cents = excluded.price_cents, set_on = current_date, set_by = excluded.set_by, active = excluded.active
  returning id into v_id;
  perform app.live_bump(array['prices']);
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;

-- CSV import: rows of { model, storage, condition, price } (price in dollars). All or nothing; every bad row is named.
create function app.prices_import(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
declare r jsonb; n integer := 0; i integer := 0; bad text[] := '{}';
begin
  if jsonb_typeof(p -> 'rows') <> 'array' or jsonb_array_length(p -> 'rows') = 0 then raise exception 'The file has no price rows.' using errcode = 'P0001'; end if;
  if jsonb_array_length(p -> 'rows') > 5000 then raise exception 'The file has more than 5,000 rows. Split it.' using errcode = 'P0001'; end if;
  for r in select * from jsonb_array_elements(p -> 'rows') loop
    i := i + 1;
    begin
      perform app.price_set(jsonb_build_object('model', r ->> 'model', 'storage', r ->> 'storage', 'condition', r ->> 'condition', 'price_cents', ((r ->> 'price')::numeric * 100)::integer));
      n := n + 1;
    exception when others then bad := bad || format('row %s: %s', i, sqlerrm);
    end;
  end loop;
  if array_length(bad, 1) > 0 then raise exception 'Nothing was imported. %', array_to_string(bad[1:5], ' ') using errcode = 'P0001'; end if;
  perform app.emit('prices.imported', 'prices', null, jsonb_build_object('rows', n), format('Price table import: %s rows', n), '/staff/prices');
  return jsonb_build_object('ok', true, 'rows', n);
end $$;

-- "These prices are still right": the weekly review. Marks every active row of a type (or all) as set today.
create function app.prices_reviewed(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
declare n integer;
begin
  update app.device_price dp set set_on = current_date, set_by = app.staff_now()
  from app.device_model m where m.id = dp.model_id and dp.active and ((p ->> 'type') is null or m.type_id = p ->> 'type');
  get diagnostics n = row_count;
  update app.todo set done_at = now() where source = 'price_review' and done_at is null;
  perform app.emit('prices.reviewed', 'prices', p ->> 'type', jsonb_build_object('rows', n), format('Prices confirmed as current: %s rows', n), '/staff/prices');
  perform app.live_bump(array['prices', 'todos']);
  return jsonb_build_object('ok', true, 'rows', n);
end $$;

-- Add or change a model by data entry (no code change for a new brand or model).
create function app.model_save(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
declare v_id uuid;
begin
  if not exists (select 1 from app.device_type where id = p ->> 'type') then raise exception 'Choose a device type.' using errcode = 'P0001'; end if;
  if coalesce(length(trim(p ->> 'name')), 0) < 2 then raise exception 'Model name is required.' using errcode = 'P0001'; end if;
  insert into app.device_model (type_id, slug, name, brand, sort, active)
  values (p ->> 'type', coalesce(nullif(p ->> 'slug', ''), trim(both '-' from regexp_replace(lower(trim(p ->> 'name')), '[^a-z0-9]+', '-', 'g'))), trim(p ->> 'name'), nullif(p ->> 'brand', ''), coalesce((p ->> 'sort')::integer, 0), coalesce((p ->> 'active')::boolean, true))
  on conflict (slug) do update set name = excluded.name, brand = excluded.brand, active = excluded.active, type_id = excluded.type_id
  returning id into v_id;
  perform app.live_bump(array['prices']);
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;

-- The weekly reminder: one open to-do for Sales to review the price table (the minute tick calls this; it adds at most one).
create function app.price_review_todo() returns void
language plpgsql security definer set search_path = app as $$
begin
  if extract(isodow from (now() at time zone 'America/Toronto')) = 1 and not exists (select 1 from app.todo where source = 'price_review' and (done_at is null or created_at > now() - interval '6 days')) then
    insert into app.todo (title, due, priority, source) values ('Review the price table and confirm the prices are current', (now() at time zone 'America/Toronto')::date, 2, 'price_review');
    perform app.live_bump(array['todos']);
  end if;
end $$;

do $$
declare t text;
begin
  foreach t in array array['device_type', 'device_model', 'condition_grade', 'device_price', 'device_price_history', 'quote'] loop
    execute format('alter table app.%I enable row level security', t);
    execute format('revoke all on app.%I from public, anon, authenticated', t);
  end loop;
end $$;
revoke all on function app.device_price_log(), app.price_current(uuid, text, text), app.catalogue(), app.quote_make(jsonb), app.quote_get(uuid), app.prices_list(jsonb), app.price_set(jsonb),
  app.prices_import(jsonb), app.prices_reviewed(jsonb), app.model_save(jsonb), app.price_review_todo() from public, anon, authenticated;
grant execute on function app.catalogue(), app.quote_make(jsonb), app.quote_get(uuid), app.price_review_todo() to service_role;
update app.schema_marker set version = 8, applied_at = now();
