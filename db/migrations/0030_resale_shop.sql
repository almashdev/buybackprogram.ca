-- The resale shop, ported from the earlier GitHub branch claude/update-contact-info-7Wnbx (its bbp_resale_inventory
-- table, admin resale pages and the public /shop). Staff list devices for sale (a bought device once it is wiped and
-- its IMEI check is clear, or any device added by hand), with photos and a price; the public shop shows what is listed
-- and a buyer asks to buy through the lead form (lead kind 'buy'). Payment and hand-over are arranged by Sales, as for
-- every other lead: the branch's card checkout is not ported until the shop's returns policy and sales tax are set.

create or replace function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

create sequence app.resale_number_seq start 1001;
create table app.resale_item (
  id             uuid primary key default gen_random_uuid(),
  number         text not null unique default ('S' || nextval('app.resale_number_seq')::text),
  sale_device_id uuid unique references app.sale_device (id) on delete set null,
  model_id       uuid references app.device_model (id) on delete set null,
  title          text not null check (char_length(title) between 3 and 100),
  storage        text check (char_length(storage) <= 10),
  condition      text not null references app.condition_grade (id),
  colour         text check (char_length(colour) <= 40),
  description    text check (char_length(description) <= 2000),
  price_cents    integer not null check (price_cents between 100 and 1000000),
  status         text not null default 'draft' check (status in ('draft', 'listed', 'reserved', 'sold')),
  listed_at      timestamptz,
  sold_at        timestamptz,
  created_by     uuid references app.staff (id) on delete set null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index resale_item_status on app.resale_item (status, updated_at desc);
create index resale_item_model on app.resale_item (model_id);
create index resale_item_condition on app.resale_item (condition);
create index resale_item_created_by on app.resale_item (created_by);

create table app.resale_photo (
  id           uuid primary key default gen_random_uuid(),
  item_id      uuid not null references app.resale_item (id) on delete cascade,
  key          text not null unique check (key ~ '^resale/[0-9]{4}/[0-9]{2}/[0-9a-f-]{36}\.(jpg|png)$'),
  content_type text not null check (content_type in ('image/jpeg', 'image/png')),
  bytes        integer not null check (bytes between 1 and 12582912),
  sort         integer not null default 100,
  added_by     uuid references app.staff (id) on delete set null,
  created_at   timestamptz not null default now()
);
create index resale_photo_item on app.resale_photo (item_id, sort, created_at);
create index resale_photo_added_by on app.resale_photo (added_by);

alter table app.resale_item enable row level security;
alter table app.resale_photo enable row level security;
revoke all on app.resale_item, app.resale_photo from public, anon, authenticated;
revoke all on sequence app.resale_number_seq from public, anon, authenticated;

insert into app.setting (key, value, label, grp, is_public) values
  ('shop_photos_max', '8', 'Most photos on one device for sale', 'shop', false);

-- Add or change a device for sale. From a bought device (device_id): only once its seller is paid, it is wiped and its IMEI check is clear;
-- the model, storage and graded condition come from that device. A listed or reserved device keeps a photo.
create function app.resale_save(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare v_id uuid := nullif(p ->> 'id', '')::uuid; v_dev app.sale_device; v_item app.resale_item; v_staff uuid := nullif(current_setting('app.staff_id', true), '')::uuid;
begin
  if v_id is null then
    if nullif(p ->> 'device_id', '') is not null then
      select * into v_dev from app.sale_device where id = (p ->> 'device_id')::uuid;
      if v_dev.id is null then raise exception 'That device was not found.' using errcode = 'P0001'; end if;
      if not exists (select 1 from app.sale where id = v_dev.sale_id and status in ('paid_out', 'closed')) then raise exception 'A device goes on sale only after its seller is paid.' using errcode = 'P0001'; end if;
      if not v_dev.wiped or v_dev.imei_check <> 'clear' then raise exception 'Wipe the device and clear its IMEI check before it goes on sale.' using errcode = 'P0001'; end if;
      if exists (select 1 from app.resale_item where sale_device_id = v_dev.id) then raise exception 'That device is already in the shop list.' using errcode = 'P0001'; end if;
    end if;
    insert into app.resale_item (sale_device_id, model_id, title, storage, condition, colour, description, price_cents, created_by)
    values (v_dev.id, v_dev.model_id, coalesce(nullif(btrim(p ->> 'title'), ''), v_dev.model_name),
      coalesce(nullif(btrim(p ->> 'storage'), ''), v_dev.storage), coalesce(nullif(p ->> 'condition', ''), v_dev.graded_condition, v_dev.quoted_condition),
      nullif(btrim(p ->> 'colour'), ''), nullif(btrim(p ->> 'description'), ''), (p ->> 'price_cents')::integer, v_staff)
    returning * into v_item;
  else
    update app.resale_item set
      title = coalesce(nullif(btrim(p ->> 'title'), ''), title),
      storage = case when p ? 'storage' then nullif(btrim(p ->> 'storage'), '') else storage end,
      condition = coalesce(nullif(p ->> 'condition', ''), condition),
      colour = case when p ? 'colour' then nullif(btrim(p ->> 'colour'), '') else colour end,
      description = case when p ? 'description' then nullif(btrim(p ->> 'description'), '') else description end,
      price_cents = coalesce((p ->> 'price_cents')::integer, price_cents), updated_at = now()
    where id = v_id and status <> 'sold' returning * into v_item;
    if v_item.id is null then raise exception 'That device is sold or was not found.' using errcode = 'P0001'; end if;
  end if;
  insert into app.activity (kind, summary, url, actor) values ('resale', 'Shop device ' || v_item.number || ' saved: ' || v_item.title, '/staff/shop', v_staff::text);
  perform app.live_bump(array['shop']);
  return jsonb_build_object('ok', true, 'id', v_item.id, 'number', v_item.number);
end $$;

-- Draft, listed, reserved, sold. Listing needs a photo; sold is final.
create function app.resale_status(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare v_to text := p ->> 'to'; v_item app.resale_item;
begin
  if v_to not in ('draft', 'listed', 'reserved', 'sold') then raise exception 'That status is not known.' using errcode = 'P0001'; end if;
  select * into v_item from app.resale_item where id = (p ->> 'id')::uuid for update;
  if v_item.id is null then raise exception 'That device was not found.' using errcode = 'P0001'; end if;
  if v_item.status = 'sold' then raise exception 'That device is sold.' using errcode = 'P0001'; end if;
  if v_to in ('listed', 'reserved') and not exists (select 1 from app.resale_photo where item_id = v_item.id) then raise exception 'Add at least one photo first.' using errcode = 'P0001'; end if;
  update app.resale_item set status = v_to, listed_at = case when v_to = 'listed' then coalesce(listed_at, now()) else listed_at end,
    sold_at = case when v_to = 'sold' then now() else null end, updated_at = now() where id = v_item.id;
  insert into app.activity (kind, summary, url, actor) values ('resale', 'Shop device ' || v_item.number || ' is now ' || v_to, '/staff/shop', current_setting('app.staff_id', true));
  perform app.live_bump(array['shop']);
  return jsonb_build_object('ok', true);
end $$;

-- A photo the server stored (type read from the bytes, key built by the server). Capped by a setting.
create function app.resale_photo_add(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare v_id uuid;
begin
  if not exists (select 1 from app.resale_item where id = (p ->> 'item_id')::uuid and status <> 'sold') then raise exception 'That device is sold or was not found.' using errcode = 'P0001'; end if;
  if (select count(*) from app.resale_photo where item_id = (p ->> 'item_id')::uuid) >= app.setting_num('shop_photos_max', 8) then raise exception 'That device has the most photos allowed. Remove one first.' using errcode = 'P0001'; end if;
  insert into app.resale_photo (item_id, key, content_type, bytes, sort, added_by)
  values ((p ->> 'item_id')::uuid, p ->> 'key', p ->> 'content_type', (p ->> 'bytes')::integer,
    coalesce((select max(sort) + 10 from app.resale_photo where item_id = (p ->> 'item_id')::uuid), 10), nullif(current_setting('app.staff_id', true), '')::uuid)
  returning id into v_id;
  update app.resale_item set updated_at = now() where id = (p ->> 'item_id')::uuid;
  perform app.live_bump(array['shop']);
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;

-- Remove a photo; returns its key so the server deletes the bytes. A listed device keeps at least one.
create function app.resale_photo_remove(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare v_ph app.resale_photo; v_status text;
begin
  select * into v_ph from app.resale_photo where id = (p ->> 'id')::uuid;
  if v_ph.id is null then raise exception 'That photo was not found.' using errcode = 'P0001'; end if;
  select status into v_status from app.resale_item where id = v_ph.item_id;
  if v_status in ('listed', 'reserved') and (select count(*) from app.resale_photo where item_id = v_ph.item_id) = 1 then raise exception 'A device in the shop keeps at least one photo. Add another first.' using errcode = 'P0001'; end if;
  delete from app.resale_photo where id = v_ph.id;
  perform app.live_bump(array['shop']);
  return jsonb_build_object('ok', true, 'key', v_ph.key);
end $$;

-- Staff: every device for sale (newest first) and the bought devices ready to list.
create function app.resale_list(p jsonb) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object(
    'items', (select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'number', i.number, 'title', i.title, 'storage', i.storage, 'condition', i.condition,
        'condition_label', g.label, 'colour', i.colour, 'description', i.description, 'price_cents', i.price_cents, 'status', i.status, 'from_sale', i.sale_device_id is not null,
        'updated_at', i.updated_at, 'photos', (select coalesce(jsonb_agg(jsonb_build_object('id', ph.id) order by ph.sort, ph.created_at), '[]') from app.resale_photo ph where ph.item_id = i.id))
        order by (i.status = 'sold'), i.updated_at desc), '[]')
      from app.resale_item i join app.condition_grade g on g.id = i.condition),
    'ready', (select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'model_name', d.model_name, 'storage', d.storage, 'condition', coalesce(d.graded_condition, d.quoted_condition),
        'sale_code', s.code) order by d.graded_at desc nulls last), '[]')
      from app.sale_device d join app.sale s on s.id = d.sale_id
      where d.wiped and d.imei_check = 'clear' and s.status in ('paid_out', 'closed') and not exists (select 1 from app.resale_item r where r.sale_device_id = d.id)),
    'conditions', (select jsonb_agg(jsonb_build_object('id', id, 'label', label) order by sort) from app.condition_grade),
    'photos_max', app.setting_num('shop_photos_max', 8)) $$;

-- Public: the devices in the shop (listed first, then reserved), and one device by its number. No staff data.
create function app.shop_item_json(i app.resale_item) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object('number', i.number, 'title', i.title, 'storage', i.storage, 'condition', i.condition,
    'condition_label', (select label from app.condition_grade where id = i.condition), 'condition_summary', (select summary from app.condition_grade where id = i.condition),
    'colour', i.colour, 'description', i.description, 'price_cents', i.price_cents, 'status', i.status, 'updated_at', i.updated_at,
    'photos', (select coalesce(jsonb_agg(ph.id order by ph.sort, ph.created_at), '[]') from app.resale_photo ph where ph.item_id = i.id)) $$;
create function app.shop_list() returns jsonb language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(app.shop_item_json(i) order by (i.status = 'reserved'), i.listed_at desc), '[]') from app.resale_item i where i.status in ('listed', 'reserved') $$;
create function app.shop_item(p_number text) returns jsonb language sql stable security definer set search_path = app as $$
  select app.shop_item_json(i) from app.resale_item i where i.number = p_number and i.status in ('listed', 'reserved') $$;
-- A photo is public only while its device is in the shop; staff see every photo.
create function app.shop_photo(p_id uuid, p_staff uuid default null) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object('key', ph.key, 'content_type', ph.content_type, 'public', i.status in ('listed', 'reserved'))
  from app.resale_photo ph join app.resale_item i on i.id = ph.item_id
  where ph.id = p_id and (i.status in ('listed', 'reserved') or exists (select 1 from app.staff s where s.id = p_staff and s.active)) $$;

revoke all on function app.resale_save(jsonb), app.resale_status(jsonb), app.resale_photo_add(jsonb), app.resale_photo_remove(jsonb), app.resale_list(jsonb),
  app.shop_item_json(app.resale_item), app.shop_list(), app.shop_item(text), app.shop_photo(uuid, uuid) from public, anon, authenticated;
grant execute on function app.shop_list(), app.shop_item(text), app.shop_photo(uuid, uuid) to service_role;

-- The door: shop work is for Sales, Intake and administrators.
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure,
  $o$  if (p_name like 'payout%' or p_name like 'identity%')$o$,
  $n$  if p_name like 'resale%' and v_role not in ('admin', 'sales', 'intake') then raise exception 'This is for Sales, Intake and administrators.' using errcode = '42501'; end if;
  if (p_name like 'payout%' or p_name like 'identity%')$n$);
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure,
  $o$    when 'staff_do:lead_hold' then return app.lead_hold(p);$o$,
  $n$    when 'staff_do:lead_hold' then return app.lead_hold(p);
    when 'staff_read:resale_list' then return app.resale_list(p);
    when 'staff_do:resale_save' then return app.resale_save(p);
    when 'staff_do:resale_status' then return app.resale_status(p);
    when 'staff_do:resale_photo_add' then return app.resale_photo_add(p);
    when 'staff_do:resale_photo_remove' then return app.resale_photo_remove(p);$n$);

-- Leads: a new kind 'buy' (someone asking to buy a device in the shop). The device and its price come from the shop row,
-- never from the form. The buyer gets the contact confirmation; Sales get the new-contact alert with the device named.
alter table app.lead drop constraint lead_kind_check;
alter table app.lead add constraint lead_kind_check check (kind in ('sell', 'bulk', 'contact', 'ask_us', 'call', 'buy'));
select pg_temp.patch_fn('app.lead_capture(jsonb)'::regprocedure,
  $o$if v_kind not in ('sell', 'bulk', 'contact', 'ask_us') then$o$,
  $n$if v_kind = 'buy' then
    select jsonb_build_object('model_name', i.title || ' (' || i.number || ')', 'storage', i.storage, 'condition', i.condition, 'condition_label', g.label, 'item', i.number), i.price_cents
      into v_dev, v_value from app.resale_item i join app.condition_grade g on g.id = i.condition where i.number = p ->> 'item' and i.status in ('listed', 'reserved');
    if v_dev is null then raise exception 'That device is no longer in the shop.' using errcode = 'P0001'; end if;
  end if;
  if v_kind not in ('sell', 'bulk', 'contact', 'ask_us', 'buy') then$n$);
select pg_temp.patch_fn('app.lead_capture(jsonb)'::regprocedure,
  $o$when 'contact' then 'contact_received' else$o$, $n$when 'contact' then 'contact_received' when 'buy' then 'contact_received' else$n$);
select pg_temp.patch_fn('app.lead_capture(jsonb)'::regprocedure,
  $o$when 'contact' then 'staff_contact_new' else$o$, $n$when 'contact' then 'staff_contact_new' when 'buy' then 'staff_contact_new' else$n$);
select pg_temp.patch_fn('app.lead_capture(jsonb)'::regprocedure,
  $o$when 'ask_us' then 'New price question: ' || v_device_name else$o$, $n$when 'ask_us' then 'New price question: ' || v_device_name when 'buy' then 'Wants to buy from the shop: ' || v_device_name else$n$);
select pg_temp.patch_fn('app.lead_capture(jsonb)'::regprocedure,
  $o$when 'ask_us' then 'Asked for a price we do not list' else$o$, $n$when 'ask_us' then 'Asked for a price we do not list' when 'buy' then 'Wants to buy a device from the shop' else$n$);

update app.schema_marker set version = 30, applied_at = now();
