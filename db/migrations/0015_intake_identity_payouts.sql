-- BuyBack 0015: the document store, seller ID checks, label and drop-off, device intake and inspection, the final
-- offer, returns, and the payout ledger with approval limits and reconciliation.
-- Ported from CarmaCars 0071 and 0602_licence_reader (ID upload and review, image purge), the handover and field photo
-- features (intake), 0012_security and 0970_r35z_roles_alerts (approval and money-limit guards, no self-approval) and the
-- money ledger. Changed: money is read as its mirror (payouts out, corrections instead of refunds); the device is
-- graded against the written checklist; the IMEI or serial is recorded and checked before any payout.

-- ---------------------------------------------------------------- documents (files live in storage; this is the index)
create table app.document (
  id           uuid primary key default gen_random_uuid(),
  kind         text not null check (kind in ('id_front', 'id_back', 'device_photo', 'intake_photo', 'label', 'return_label', 'bulk_list', 'other')),
  sale_id      uuid references app.sale (id) on delete set null,
  seller_id    uuid references app.seller (id) on delete set null,
  device_id    uuid references app.sale_device (id) on delete set null,
  storage_key  text not null unique,
  content_type text not null,
  bytes        integer not null check (bytes > 0),
  sha256       text not null,
  by_staff     uuid references app.staff (id) on delete set null,
  created_at   timestamptz not null default now(),
  purge_after  timestamptz,
  purged_at    timestamptz
);
create index document_sale on app.document (sale_id);
create index document_seller on app.document (seller_id);
create index document_device on app.document (device_id);
create index document_by_staff on app.document (by_staff);
create index document_purge on app.document (purge_after) where purged_at is null and purge_after is not null;

-- The server has checked the bytes and stored the file; this records it. p: kind, sale_id, device_id, key, content_type, bytes, sha256, staff_id
create function app.document_add(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
declare s app.sale; v_id uuid; v_kind text := p ->> 'kind'; v_staff uuid := (p ->> 'staff_id')::uuid; v_seller uuid;
begin
  select * into s from app.sale where id = (p ->> 'sale_id')::uuid;
  if s.id is null then raise exception 'That sale was not found.' using errcode = 'P0001'; end if;
  if v_staff is null and v_kind not in ('id_front', 'id_back', 'device_photo') then raise exception 'That file type is not accepted here.' using errcode = 'P0001'; end if;
  if v_staff is not null and not exists (select 1 from app.staff where id = v_staff and active) then raise exception 'You do not have access.' using errcode = '42501'; end if;
  if v_staff is null and (select count(*) from app.document where sale_id = s.id and by_staff is null and purged_at is null) >= 24 then raise exception 'This sale already has the most files it can hold. Write to us if you need to send more.' using errcode = 'P0001'; end if;
  v_seller := case when v_kind in ('id_front', 'id_back') then s.seller_id end;
  if v_kind in ('id_front', 'id_back') and v_seller is null then raise exception 'Accept the offer first, then add your ID.' using errcode = 'P0001'; end if;
  insert into app.document (kind, sale_id, seller_id, device_id, storage_key, content_type, bytes, sha256, by_staff)
  values (v_kind, s.id, coalesce(v_seller, s.seller_id), (p ->> 'device_id')::uuid, p ->> 'key', p ->> 'content_type', (p ->> 'bytes')::integer, p ->> 'sha256', v_staff) returning id into v_id;
  if v_kind = 'id_front' then perform app.identity_submit(s, v_id); end if;
  perform app.live_bump(array['sales']);
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;

-- ---------------------------------------------------------------- seller ID check
create table app.identity_check (
  id          uuid primary key default gen_random_uuid(),
  seller_id   uuid not null references app.seller (id) on delete cascade,
  sale_id     uuid references app.sale (id) on delete set null,
  doc_id      uuid references app.document (id) on delete set null,
  status      text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  reason      text,
  reviewed_by uuid references app.staff (id) on delete set null,
  reviewed_at timestamptz,
  created_at  timestamptz not null default now()
);
create index identity_check_seller on app.identity_check (seller_id, created_at desc);
create index identity_check_sale on app.identity_check (sale_id);
create index identity_check_doc on app.identity_check (doc_id);
create index identity_check_reviewer on app.identity_check (reviewed_by);
create unique index identity_check_one_pending on app.identity_check (seller_id) where status = 'pending';

create function app.identity_submit(s app.sale, p_doc uuid) returns void
language plpgsql security definer set search_path = app as $$
begin
  if exists (select 1 from app.seller where id = s.seller_id and id_verified_until > now()) then return; end if;
  insert into app.identity_check (seller_id, sale_id, doc_id) values (s.seller_id, s.id, p_doc)
  on conflict (seller_id) where status = 'pending' do update set doc_id = excluded.doc_id, sale_id = excluded.sale_id, created_at = now();
  perform app.notify_staff('staff_identity_review', array['finance'], app.sale_vars(s), 'An ID is waiting for review', '/staff/identity', 'normal', 'id-review:' || s.seller_id || ':' || now()::date);
  perform app.live_bump(array['identity']);
end $$;
-- One-screen review (Finance and Admin). Approve: the name on the ID matches the signer. Reject: say why in plain words.
create function app.identity_review(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
declare c app.identity_check; v_ok boolean := coalesce((p ->> 'approve')::boolean, false); s app.seller; v_sale app.sale; v_days integer := greatest(app.setting_num('id_image_retention_days', 30)::integer, 0);
begin
  select * into c from app.identity_check where id = (p ->> 'id')::uuid for update;
  if c.id is null or c.status <> 'pending' then raise exception 'That ID check is not waiting for review.' using errcode = 'P0001'; end if;
  if not v_ok and nullif(trim(p ->> 'reason'), '') is null then raise exception 'Reason is required to reject an ID.' using errcode = 'P0001'; end if;
  update app.identity_check set status = case when v_ok then 'approved' else 'rejected' end, reason = left(nullif(trim(p ->> 'reason'), ''), 300), reviewed_by = app.staff_now(), reviewed_at = now() where id = c.id;
  update app.document set purge_after = now() + make_interval(days => v_days) where seller_id = c.seller_id and kind in ('id_front', 'id_back') and purged_at is null;
  if v_ok then update app.seller set id_verified_at = now(), id_verified_until = now() + make_interval(months => greatest(app.setting_num('id_valid_months', 24)::integer, 1)) where id = c.seller_id; end if;
  select * into s from app.seller where id = c.seller_id;
  select * into v_sale from app.sale where id = c.sale_id;
  perform app.notify(case when v_ok then 'seller_identity_approved' else 'seller_identity_rejected' end, s.email,
    jsonb_build_object('first_name', app.first_name(s.name), 'reason', coalesce(nullif(trim(p ->> 'reason'), ''), ''), 'sale_token', coalesce(v_sale.token, ''), 'sale_code', coalesce(v_sale.code, '')), 'id-result:' || c.id);
  perform app.emit('identity.reviewed', 'seller', c.seller_id::text, jsonb_build_object('approved', v_ok), case when v_ok then 'A seller ID was approved' else 'A seller ID was rejected' end, '/staff/identity');
  perform app.live_bump(array['identity', 'sales', 'payouts']);
  return jsonb_build_object('ok', true);
end $$;
create function app.identity_queue(p jsonb) returns jsonb
language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'created_at', c.created_at, 'status', c.status, 'reason', c.reason, 'reviewed_at', c.reviewed_at, 'seller_name', s.name, 'signer_name', (select a.signer_name from app.agreement a where a.sale_id = c.sale_id),
    'address', s.address, 'sale_id', c.sale_id, 'sale_code', (select code from app.sale where id = c.sale_id), 'doc_id', case when d.purged_at is null then d.id end,
    'docs', (select coalesce(jsonb_agg(x.id order by x.kind desc), '[]'::jsonb) from app.document x where x.seller_id = c.seller_id and x.kind in ('id_front', 'id_back') and x.purged_at is null)) order by (c.status = 'pending') desc, c.created_at desc), '[]'::jsonb)
  from (select * from app.identity_check where status = 'pending' or reviewed_at > now() - interval '14 days' order by created_at desc limit 200) c
  join app.seller s on s.id = c.seller_id left join app.document d on d.id = c.doc_id $$;
-- The purge job: files past their date. The server deletes each from storage, then confirms.
create function app.documents_purge_take(p_limit integer) returns jsonb language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'key', storage_key)), '[]'::jsonb) from (select id, storage_key from app.document where purged_at is null and purge_after < now() order by purge_after limit least(p_limit, 200)) d $$;
create function app.documents_purged(p_ids uuid[]) returns void language sql security definer set search_path = app as $$
  update app.document set purged_at = now() where id = any (p_ids) and purged_at is null and purge_after < now() $$;

-- May this person open this file? Staff by role (ID images: Finance and Admin only); a seller only their own sale's files.
create function app.document_open(p_id uuid, p_staff uuid, p_seller uuid, p_sale_token text) returns jsonb
language plpgsql security definer set search_path = app as $$
declare d app.document; v_role text;
begin
  select * into d from app.document where id = p_id and purged_at is null;
  if d.id is null then return null; end if;
  if p_staff is not null then
    select case when owner then 'admin' else role end into v_role from app.staff where id = p_staff and active;
    if v_role is null or (d.kind in ('id_front', 'id_back') and v_role not in ('admin', 'finance')) then return null; end if;
    if d.kind in ('id_front', 'id_back') then insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'id_image_opened', d.id::text, '{}'::jsonb); end if;
  elsif p_seller is not null then
    if d.kind in ('id_front', 'id_back') or not exists (select 1 from app.sale where id = d.sale_id and seller_id = p_seller) then return null; end if;
  elsif p_sale_token is not null and length(p_sale_token) >= 32 then
    if d.kind in ('id_front', 'id_back') or not exists (select 1 from app.sale where id = d.sale_id and token = p_sale_token) then return null; end if;
  else return null;
  end if;
  return jsonb_build_object('key', d.storage_key, 'content_type', d.content_type, 'kind', d.kind);
end $$;

-- ---------------------------------------------------------------- label and drop-off (Intake, Sales and Admin)
create function app.label_set(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
declare s app.sale; v_track text := upper(regexp_replace(coalesce(p ->> 'tracking', ''), '\s', '', 'g'));
begin
  select * into s from app.sale where id = (p ->> 'id')::uuid for update;
  if s.id is null then raise exception 'That sale was not found.' using errcode = 'P0001'; end if;
  if s.status not in ('accepted', 'label_sent', 'dropoff_booked') then raise exception 'A label can be sent once the offer is accepted and before the device arrives.' using errcode = 'P0001'; end if;
  if not exists (select 1 from app.agreement where sale_id = s.id) then raise exception 'The seller has not signed the bill of sale yet.' using errcode = 'P0001'; end if;
  if v_track !~ '^[A-Z0-9]{8,40}$' then raise exception 'The tracking number is required (letters and digits).' using errcode = 'P0001'; end if;
  update app.sale set status = 'label_sent', route = 'mail', label_carrier = left(coalesce(nullif(trim(p ->> 'carrier'), ''), app.setting_text('label_carrier_default', 'Canada Post')), 60), label_tracking = v_track, label_sent_at = now() where id = s.id returning * into s;
  update app.todo set done_at = now() where source = 'sale_route:' || s.id and done_at is null;
  perform app.notify('device_label_ready', app.sale_email(s), app.sale_vars(s), 'label:' || s.id || ':' || v_track);
  perform app.emit('sale.label', 'sale', s.id::text, '{}'::jsonb, 'Prepaid label sent for ' || s.code, '/staff/sales/' || s.id);
  perform app.live_bump(array['sales', 'todos']);
  return jsonb_build_object('ok', true);
end $$;
create function app.dropoff_set(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
declare s app.sale; v_at timestamptz := case when (p ->> 'at') ~ '(Z|[+-][0-9]{2}:?[0-9]{2})$' then (p ->> 'at')::timestamptz else (p ->> 'at')::timestamp at time zone 'America/Toronto' end;
begin
  select * into s from app.sale where id = (p ->> 'id')::uuid for update;
  if s.id is null then raise exception 'That sale was not found.' using errcode = 'P0001'; end if;
  if s.status not in ('accepted', 'label_sent', 'dropoff_booked') then raise exception 'A drop-off can be booked once the offer is accepted and before the device arrives.' using errcode = 'P0001'; end if;
  if v_at is null or v_at < now() - interval '1 hour' or v_at > now() + interval '60 days' then raise exception 'Choose a drop-off time in the next 60 days.' using errcode = 'P0001'; end if;
  if app.setting_text('dropoff_address_text', '') = '' then raise exception 'Set the drop-off address in Settings first: it is sent to the seller.' using errcode = 'P0001'; end if;
  update app.sale set status = 'dropoff_booked', route = 'dropoff', dropoff_at = v_at where id = s.id returning * into s;
  update app.todo set done_at = now() where source = 'sale_route:' || s.id and done_at is null;
  perform app.notify('device_dropoff_booked', app.sale_email(s), app.sale_vars(s), 'dropoff:' || s.id || ':' || v_at);
  perform app.live_bump(array['sales', 'todos']);
  return jsonb_build_object('ok', true);
end $$;

-- ---------------------------------------------------------------- intake: receive, inspect, grade (Intake and Admin)
-- Receive by code: the scanner types the code printed on the packing slip.
create function app.intake_receive(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
declare s app.sale; v_code text := upper(trim(coalesce(p ->> 'code', '')));
begin
  if v_code !~ '^BB-' then v_code := 'BB-' || v_code; end if;
  select * into s from app.sale where code = v_code or id::text = p ->> 'id' for update;
  if s.id is null then raise exception 'No sale has that code. Check the packing slip, or search by the seller''s name.' using errcode = 'P0001'; end if;
  if s.status in ('received', 'inspected', 'final_offer_sent', 'final_offer_accepted', 'paid_out', 'closed') then raise exception 'Sale % is already received.', s.code using errcode = 'P0001'; end if;
  if s.status not in ('accepted', 'label_sent', 'dropoff_booked') then raise exception 'Sale % is % and cannot be received.', s.code, replace(s.status, '_', ' ') using errcode = 'P0001'; end if;
  update app.sale set status = 'received', received_at = now(), received_by = app.staff_now() where id = s.id returning * into s;
  update app.todo set done_at = now() where source = 'sale_route:' || s.id and done_at is null;
  insert into app.todo (title, due, priority, source, kind, role, url) values ('Inspect ' || s.code || ': ' || s.title, (now() at time zone 'America/Toronto')::date, 1, 'sale_inspect:' || s.id, 'sale', 'intake', '/staff/sales/' || s.id);
  perform app.notify('device_received', app.sale_email(s), app.sale_vars(s), 'received:' || s.id);
  perform app.emit('sale.received', 'sale', s.id::text, '{}'::jsonb, 'Device received: ' || s.code, '/staff/sales/' || s.id);
  perform app.live_bump(array['sales', 'todos', 'intake']);
  return jsonb_build_object('ok', true, 'id', s.id, 'code', s.code);
end $$;

create function app.imei_valid(p text) returns boolean language sql immutable set search_path = app as $$
  select p ~ '^[0-9]{15}$' and (select sum(case when i % 2 = 0 then (d * 2) / 10 + (d * 2) % 10 else d end) % 10 = 0
    from (select i, substr(p, i, 1)::integer d from generate_series(1, 15) i) x) $$;

-- Grade one device against the checklist. p: device_id, condition, imei, serial, lock_state, wiped, note, checklist {}
create function app.intake_grade(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
declare d app.sale_device; s app.sale; v_imei text := nullif(regexp_replace(coalesce(p ->> 'imei', ''), '[^0-9]', '', 'g'), ''); v_serial text := nullif(upper(regexp_replace(coalesce(p ->> 'serial', ''), '[^A-Za-z0-9]', '', 'g')), '');
  v_cond text := p ->> 'condition'; v_lock text := coalesce(nullif(p ->> 'lock_state', ''), 'unknown'); v_final integer; v_other text;
begin
  select * into d from app.sale_device where id = (p ->> 'device_id')::uuid for update;
  if d.id is null then raise exception 'That device was not found.' using errcode = 'P0001'; end if;
  select * into s from app.sale where id = d.sale_id for update;
  if s.status not in ('received', 'inspected') then raise exception 'Receive the device first, then inspect it.' using errcode = 'P0001'; end if;
  if not exists (select 1 from app.condition_grade where id = v_cond) then raise exception 'Choose the grade from the checklist.' using errcode = 'P0001'; end if;
  if v_imei is null and v_serial is null then raise exception 'The IMEI or the serial number is required.' using errcode = 'P0001'; end if;
  if v_imei is not null and not app.imei_valid(v_imei) then raise exception 'That IMEI is not valid. It has 15 digits; dial *#06# on the device to read it.' using errcode = 'P0001'; end if;
  if v_serial is not null and v_serial !~ '^[A-Z0-9]{6,20}$' then raise exception 'That serial number does not look right.' using errcode = 'P0001'; end if;
  if v_lock not in ('none', 'activation_lock', 'managed', 'passcode') then raise exception 'Say whether the device is locked.' using errcode = 'P0001'; end if;
  select x.code into v_other from app.sale_device o join app.sale x on x.id = o.sale_id where o.id <> d.id and ((v_imei is not null and o.imei = v_imei) or (v_serial is not null and o.serial = v_serial)) and x.status not in ('returned', 'cancelled') limit 1;
  -- the price for the grade found: the table price for that grade, never more than what was offered for this device
  select least(d.unit_cents, dp.price_cents) into v_final from app.device_price dp where dp.model_id = d.model_id and dp.storage = d.storage and dp.condition = v_cond;
  if v_cond = d.quoted_condition or (select sort from app.condition_grade where id = v_cond) < (select sort from app.condition_grade where id = d.quoted_condition) then v_final := d.unit_cents; end if;
  if v_lock <> 'none' then v_final := 0; end if;
  update app.sale_device set imei = v_imei, serial = v_serial, graded_condition = v_cond, lock_state = v_lock, wiped = coalesce((p ->> 'wiped')::boolean, false), grade_note = left(nullif(trim(p ->> 'note'), ''), 500),
    checklist = coalesce(p -> 'checklist', '{}'::jsonb), final_unit_cents = v_final, graded_by = app.staff_now(), graded_at = now(),
    imei_check = case when v_other is not null then 'flagged' when imei is distinct from v_imei or serial is distinct from v_serial then 'pending' else imei_check end,
    imei_check_note = case when v_other is not null then 'The same IMEI or serial is on sale ' || v_other else imei_check_note end where id = d.id;
  perform app.live_bump(array['sales', 'intake']);
  return jsonb_build_object('ok', true, 'final_unit_cents', v_final, 'needs_price', v_final is null, 'duplicate_of', v_other);
end $$;

-- The stolen, financed and lock check. In this release a person runs the check and records the result and where it was
-- checked; the provider adapter arrives with the compliance release. Flagged holds the payout until an Admin decides.
create function app.imei_check_set(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
declare d app.sale_device; v text := p ->> 'result';
begin
  select * into d from app.sale_device where id = (p ->> 'device_id')::uuid for update;
  if d.id is null then raise exception 'That device was not found.' using errcode = 'P0001'; end if;
  if v not in ('clear', 'flagged') then raise exception 'Record the result as clear or flagged.' using errcode = 'P0001'; end if;
  if d.imei is null and d.serial is null then raise exception 'Record the IMEI or serial number first.' using errcode = 'P0001'; end if;
  if nullif(trim(p ->> 'note'), '') is null then raise exception 'Say where the number was checked.' using errcode = 'P0001'; end if;
  if d.imei_check = 'flagged' and v = 'clear' and app.role_now() <> 'admin' then raise exception 'A flagged device can be cleared by an Admin only.' using errcode = 'P0001'; end if;
  update app.sale_device set imei_check = v, imei_check_note = left(trim(p ->> 'note'), 300), imei_checked_by = app.staff_now(), imei_checked_at = now() where id = d.id;
  if v = 'flagged' then perform app.notify_staff('staff_risk_hold', array['finance'], app.sale_vars((select s from app.sale s where s.id = d.sale_id)), 'A device was flagged on its IMEI check', '/staff/sales/' || d.sale_id, 'urgent', 'imei-flag:' || d.id); end if;
  perform app.live_bump(array['sales', 'payouts']);
  return jsonb_build_object('ok', true);
end $$;

-- Finish the inspection. Same total as offered: the price is confirmed and the payout becomes due. Lower: a final offer
-- goes to the seller with the reason. p: id, reason (needed when lower), final_cents (optional override, Admin above the table)
create function app.intake_finish(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
declare s app.sale; v_total integer; v_missing integer; v_reason text := nullif(trim(p ->> 'reason'), ''); v_over integer := (p ->> 'final_cents')::integer;
begin
  select * into s from app.sale where id = (p ->> 'id')::uuid for update;
  if s.id is null then raise exception 'That sale was not found.' using errcode = 'P0001'; end if;
  if s.status <> 'received' then raise exception 'This sale is not waiting for inspection.' using errcode = 'P0001'; end if;
  select count(*) filter (where graded_at is null), sum(final_unit_cents) into v_missing, v_total from app.sale_device where sale_id = s.id;
  if v_missing > 0 then raise exception '% of the devices on this sale are not graded yet.', v_missing using errcode = 'P0001'; end if;
  if exists (select 1 from app.sale_device where sale_id = s.id and final_unit_cents is null) and v_over is null then raise exception 'There is no table price for the grade found. Enter the final offer amount.' using errcode = 'P0001'; end if;
  if (select count(*) from app.document where sale_id = s.id and kind = 'intake_photo' and purged_at is null) = 0 then raise exception 'Add at least one inspection photo first.' using errcode = 'P0001'; end if;
  v_total := coalesce(v_over, case when v_total = 0 then 0 else v_total + s.bonus_cents end);
  if v_total < 0 or v_total > 100000000 then raise exception 'That amount is not valid.' using errcode = 'P0001'; end if;
  if v_total > s.offer_cents and app.role_now() <> 'admin' then raise exception 'Only an Admin can pay more than the accepted offer.' using errcode = 'P0001'; end if;
  update app.todo set done_at = now() where source = 'sale_inspect:' || s.id and done_at is null;
  if v_total >= s.offer_cents then
    update app.sale set status = 'inspected', inspected_at = now(), final_cents = v_total where id = s.id returning * into s;
    perform app.payout_due(s);
    perform app.notify('device_inspected_ok', app.sale_email(s), app.sale_vars(s), 'inspected:' || s.id);
    perform app.emit('sale.inspected', 'sale', s.id::text, '{}'::jsonb, 'Inspection confirmed the offer: ' || s.code, '/staff/sales/' || s.id);
  elsif v_total = 0 then
    if v_reason is null then raise exception 'Say why this device cannot be bought. The seller reads it.' using errcode = 'P0001'; end if;
    update app.sale set status = 'return_due', inspected_at = now(), final_cents = 0, return_reason = left(v_reason, 500), return_due_by = (now() at time zone 'America/Toronto')::date + greatest(app.setting_num('return_days', 7)::integer, 1) where id = s.id returning * into s;
    insert into app.todo (title, due, priority, source, kind, role, url) values ('Send back ' || s.code || ' (cannot be bought)', s.return_due_by, 1, 'sale_return:' || s.id, 'sale', 'intake', '/staff/sales/' || s.id);
    perform app.notify('device_return_started', app.sale_email(s), app.sale_vars(s), 'return-start:' || s.id);
    perform app.emit('sale.rejected', 'sale', s.id::text, '{}'::jsonb, 'Device cannot be bought, return started: ' || s.code, '/staff/sales/' || s.id);
  else
    if v_reason is null then raise exception 'Say why the final offer is lower. The seller reads it.' using errcode = 'P0001'; end if;
    update app.sale set status = 'final_offer_sent', inspected_at = now(), final_cents = v_total, final_offer_reason = left(v_reason, 500), final_offer_at = now() where id = s.id returning * into s;
    perform app.notify('final_offer_ready', app.sale_email(s), app.sale_vars(s) || jsonb_build_object('answer_by', app.day_text(now() + make_interval(days => greatest(app.setting_num('final_offer_days', 7)::integer, 1)))), 'final-offer:' || s.id);
    perform app.emit('sale.final_offer', 'sale', s.id::text, jsonb_build_object('cents', v_total), 'Final offer sent: ' || s.code, '/staff/sales/' || s.id);
  end if;
  perform app.live_bump(array['sales', 'todos', 'intake', 'payouts']);
  return jsonb_build_object('ok', true, 'status', s.status, 'final_cents', s.final_cents);
end $$;

-- The seller answers the final offer.
create function app.final_offer_decide(p_sale uuid, p_accept boolean) returns jsonb
language plpgsql security definer set search_path = app as $$
declare s app.sale;
begin
  select * into s from app.sale where id = p_sale for update;
  if s.id is null or s.status <> 'final_offer_sent' then raise exception 'This final offer has already been answered.' using errcode = 'P0001'; end if;
  perform set_config('app.actor', 'seller', true);
  if p_accept then
    update app.sale set status = 'final_offer_accepted', final_decided_at = now() where id = s.id returning * into s;
    perform app.payout_due(s);
    perform app.emit('sale.final_accepted', 'sale', s.id::text, '{}'::jsonb, 'Final offer accepted: ' || s.code, '/staff/sales/' || s.id);
  else
    update app.sale set status = 'return_due', final_decided_at = now(), return_reason = 'The seller declined the final offer', return_due_by = (now() at time zone 'America/Toronto')::date + greatest(app.setting_num('return_days', 7)::integer, 1) where id = s.id returning * into s;
    insert into app.todo (title, due, priority, source, kind, role, url) values ('Send back ' || s.code || ' (final offer declined)', s.return_due_by, 1, 'sale_return:' || s.id, 'sale', 'intake', '/staff/sales/' || s.id);
    perform app.notify_staff('staff_final_offer_declined', array['intake', 'sales'], app.sale_vars(s), 'Final offer declined: ' || s.code, '/staff/sales/' || s.id, 'urgent', 'final-declined:' || s.id);
    perform app.notify('device_return_started', app.sale_email(s), app.sale_vars(s), 'return-start:' || s.id);
  end if;
  perform app.live_bump(array['sales', 'todos', 'intake', 'payouts']);
  return jsonb_build_object('ok', true, 'status', s.status);
end $$;

create function app.return_ship(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
declare s app.sale; v_track text := upper(regexp_replace(coalesce(p ->> 'tracking', ''), '\s', '', 'g'));
begin
  select * into s from app.sale where id = (p ->> 'id')::uuid for update;
  if s.id is null or s.status <> 'return_due' then raise exception 'This sale is not waiting for a return.' using errcode = 'P0001'; end if;
  if v_track !~ '^[A-Z0-9]{8,40}$' and coalesce((p ->> 'handed_back')::boolean, false) is not true then raise exception 'Enter the return tracking number, or tick that the device was handed back in person.' using errcode = 'P0001'; end if;
  update app.sale set status = 'returned', return_tracking = nullif(v_track, ''), returned_at = now(), closed_at = now() where id = s.id returning * into s;
  update app.todo set done_at = now() where source = 'sale_return:' || s.id and done_at is null;
  perform app.notify('device_returned', app.sale_email(s), app.sale_vars(s), 'returned:' || s.id);
  perform app.emit('sale.returned', 'sale', s.id::text, '{}'::jsonb, 'Device sent back: ' || s.code, '/staff/sales/' || s.id);
  perform app.live_bump(array['sales', 'todos', 'intake']);
  return jsonb_build_object('ok', true);
end $$;

-- ---------------------------------------------------------------- the payout ledger (Finance and Admin)
create table app.payout (
  id           uuid primary key default gen_random_uuid(),
  sale_id      uuid not null references app.sale (id),
  seller_id    uuid references app.seller (id) on delete set null,
  kind         text not null default 'payout' check (kind in ('payout', 'correction')),
  amount_cents integer not null check (amount_cents <> 0),
  method       text,
  status       text not null default 'due' check (status in ('due', 'ready', 'approved', 'sent', 'failed', 'void')),
  needs_approval boolean not null default false,
  due_at       timestamptz not null default now(),
  prepared_by  uuid references app.staff (id) on delete set null,
  prepared_at  timestamptz,
  approved_by  uuid references app.staff (id) on delete set null,
  approved_at  timestamptz,
  sent_by      uuid references app.staff (id) on delete set null,
  sent_at      timestamptz,
  reference    text,
  fail_reason  text,
  note         text,
  late_alerted_at timestamptz,
  created_at   timestamptz not null default now()
);
create index payout_sale on app.payout (sale_id);
create index payout_seller on app.payout (seller_id);
create index payout_prepared_by on app.payout (prepared_by);
create index payout_approved_by on app.payout (approved_by);
create index payout_sent_by on app.payout (sent_by);
create index payout_status on app.payout (status, due_at);
create unique index payout_one_open on app.payout (sale_id) where kind = 'payout' and status in ('due', 'ready', 'approved', 'sent');
create table app.payout_day (
  day               date primary key,
  ledger_cents      integer not null,
  bank_cents        integer not null,
  matched           boolean not null,
  note              text,
  reconciled_by     uuid references app.staff (id) on delete set null,
  reconciled_at     timestamptz not null default now()
);
create index payout_day_by on app.payout_day (reconciled_by);

-- What still stands between this sale and its payout, in plain words. Empty means it may be paid.
create function app.payout_blockers(p_sale uuid) returns text[]
language sql stable security definer set search_path = app as $$
  select array_remove(array[
    case when not exists (select 1 from app.agreement a where a.sale_id = s.id) then 'The bill of sale is not signed' end,
    case when app.setting_bool('id_check_required', true) and not exists (select 1 from app.seller x where x.id = s.seller_id and x.id_verified_until > now()) then 'The seller''s ID is not approved' end,
    case when exists (select 1 from app.sale_device d where d.sale_id = s.id and d.final_unit_cents is distinct from 0 and d.imei_check <> 'clear') then 'The IMEI check is not clear for every device' end,
    case when s.status not in ('inspected', 'final_offer_accepted', 'paid_out') then 'The final price is not settled' end,
    case when (select x.payout_method from app.seller x where x.id = s.seller_id) is null then 'The seller has not chosen how to be paid' end], null)
  from app.sale s where s.id = p_sale $$;

create function app.payout_due(s app.sale) returns void
language plpgsql security definer set search_path = app as $$
declare v_id uuid;
begin
  if coalesce(s.final_cents, 0) <= 0 then return; end if;
  insert into app.payout (sale_id, seller_id, amount_cents, method, needs_approval)
  values (s.id, s.seller_id, s.final_cents, (select payout_method from app.seller where id = s.seller_id), s.final_cents > app.setting_num('payout_finance_limit_cents', 100000))
  on conflict do nothing returning id into v_id;
  if v_id is null then return; end if;
  perform app.notify_staff('staff_payout_due', array['finance'], app.sale_vars(s), 'Payout due: ' || s.code || ', ' || app.money(s.final_cents), '/staff/payouts', 'normal', 'payout-due:' || v_id);
  perform app.live_bump(array['payouts']);
end $$;

-- Finance checks the payout and marks it ready. Over the limit it then waits for an Admin who is not the preparer.
create function app.payout_prepare(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
declare y app.payout; b text[]; s app.sale;
begin
  select * into y from app.payout where id = (p ->> 'id')::uuid for update;
  if y.id is null or y.status not in ('due', 'failed') then raise exception 'That payout is not waiting to be prepared.' using errcode = 'P0001'; end if;
  select * into s from app.sale where id = y.sale_id;
  if y.kind = 'payout' then
    b := app.payout_blockers(y.sale_id);
    if array_length(b, 1) > 0 then raise exception 'This payout cannot go yet. %.', array_to_string(b, '. ') using errcode = 'P0001'; end if;
  end if;
  update app.payout set status = 'ready', prepared_by = app.staff_now(), prepared_at = now(), approved_by = null, approved_at = null, fail_reason = null,
    method = (select payout_method from app.seller where id = y.seller_id), needs_approval = abs(amount_cents) > app.setting_num('payout_finance_limit_cents', 100000) or kind = 'correction' where id = y.id returning * into y;
  if y.needs_approval then perform app.notify_staff('staff_approval_needed', array[]::text[], app.sale_vars(s) || jsonb_build_object('amount', app.money(abs(y.amount_cents))), 'A payout needs your approval: ' || app.money(abs(y.amount_cents)), '/staff/payouts?view=approve', 'urgent', 'payout-approve:' || y.id || ':' || now()::date); end if;
  perform app.live_bump(array['payouts']);
  return jsonb_build_object('ok', true, 'needs_approval', y.needs_approval);
end $$;
create function app.payout_approve(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
declare y app.payout;
begin
  select * into y from app.payout where id = (p ->> 'id')::uuid for update;
  if y.id is null or y.status <> 'ready' or not y.needs_approval then raise exception 'That payout is not waiting for approval.' using errcode = 'P0001'; end if;
  if app.role_now() <> 'admin' then raise exception 'A payout above the Finance limit needs an Admin.' using errcode = '42501'; end if;
  if y.prepared_by = app.staff_now() then raise exception 'You prepared this payout, so someone else must approve it.' using errcode = '42501'; end if;
  update app.payout set status = 'approved', approved_by = app.staff_now(), approved_at = now() where id = y.id;
  perform app.emit('payout.approved', 'payout', y.id::text, jsonb_build_object('cents', y.amount_cents), 'Payout approved: ' || app.money(abs(y.amount_cents)), '/staff/payouts');
  perform app.live_bump(array['payouts']);
  return jsonb_build_object('ok', true);
end $$;
-- Record the payout as sent, with the bank's reference. The sale becomes paid out and the seller is told.
create function app.payout_send(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
declare y app.payout; s app.sale; b text[]; v_ref text := nullif(trim(p ->> 'reference'), '');
begin
  select * into y from app.payout where id = (p ->> 'id')::uuid for update;
  if y.id is null or y.status not in ('ready', 'approved') then raise exception 'Prepare this payout first.' using errcode = 'P0001'; end if;
  if y.needs_approval and y.status <> 'approved' then raise exception 'This payout is above the Finance limit and waits for an Admin approval.' using errcode = 'P0001'; end if;
  if v_ref is null or length(v_ref) < 4 then raise exception 'The payment reference is required (the e-Transfer confirmation number, the receipt number or the cheque number).' using errcode = 'P0001'; end if;
  select * into s from app.sale where id = y.sale_id for update;
  if y.kind = 'payout' then
    b := app.payout_blockers(y.sale_id);
    if array_length(b, 1) > 0 then raise exception 'This payout cannot go yet. %.', array_to_string(b, '. ') using errcode = 'P0001'; end if;
  end if;
  update app.payout set status = 'sent', sent_by = app.staff_now(), sent_at = now(), reference = left(v_ref, 80) where id = y.id returning * into y;
  if y.kind = 'payout' then
    update app.sale set status = 'paid_out', paid_at = now() where id = s.id returning * into s;
    perform app.notify('payout_sent', app.sale_email(s), app.sale_vars(s) || jsonb_build_object('amount', app.money(y.amount_cents), 'payout_method', coalesce((select x ->> 'label' from jsonb_array_elements(app.payout_methods()) x where x ->> 'id' = y.method), y.method, ''), 'reference', right(y.reference, 6)), 'payout-sent:' || y.id);
  end if;
  perform app.emit('payout.sent', 'payout', y.id::text, jsonb_build_object('cents', y.amount_cents), 'Payout sent: ' || app.money(abs(y.amount_cents)) || ' for ' || s.code, '/staff/sales/' || s.id);
  perform app.live_bump(array['payouts', 'sales']);
  return jsonb_build_object('ok', true);
end $$;
create function app.payout_fail(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
declare y app.payout; s app.sale;
begin
  if nullif(trim(p ->> 'reason'), '') is null then raise exception 'Reason is required.' using errcode = 'P0001'; end if;
  select * into y from app.payout where id = (p ->> 'id')::uuid for update;
  if y.id is null or y.status not in ('ready', 'approved', 'sent') then raise exception 'That payout cannot be marked as failed.' using errcode = 'P0001'; end if;
  if y.status = 'sent' and y.sent_at < now() - interval '30 days' then raise exception 'That payout is older than 30 days. Record a correction instead.' using errcode = 'P0001'; end if;
  select * into s from app.sale where id = y.sale_id;
  update app.payout set status = 'failed', fail_reason = left(trim(p ->> 'reason'), 300), approved_by = null, approved_at = null where id = y.id;
  perform app.notify('payout_failed', app.sale_email(s), app.sale_vars(s) || jsonb_build_object('amount', app.money(y.amount_cents)), 'payout-failed:' || y.id || ':' || now()::date);
  perform app.live_bump(array['payouts', 'sales']);
  return jsonb_build_object('ok', true);
end $$;
-- A correction after a payout (the mirror of a refund): a top-up or an amount to recover. Admin only, always approved by a second person.
create function app.payout_correct(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
declare s app.sale; v integer := (p ->> 'amount_cents')::integer; v_id uuid;
begin
  select * into s from app.sale where id = (p ->> 'sale_id')::uuid;
  if s.id is null or s.status not in ('paid_out', 'closed') then raise exception 'A correction is for a sale that was already paid.' using errcode = 'P0001'; end if;
  if v is null or v = 0 or abs(v) > 1000000 then raise exception 'Enter the correction amount (a minus sign for money to recover).' using errcode = 'P0001'; end if;
  if nullif(trim(p ->> 'note'), '') is null then raise exception 'Reason is required.' using errcode = 'P0001'; end if;
  insert into app.payout (sale_id, seller_id, kind, amount_cents, method, status, needs_approval, prepared_by, prepared_at, note)
  values (s.id, s.seller_id, 'correction', v, (select payout_method from app.seller where id = s.seller_id), 'ready', true, app.staff_now(), now(), left(trim(p ->> 'note'), 300)) returning id into v_id;
  perform app.live_bump(array['payouts']);
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;
-- Reconcile one day: the total the bank shows against the ledger's sent payouts for that Toronto day.
create function app.payout_day_reconcile(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
declare v_day date := (p ->> 'day')::date; v_bank integer := (p ->> 'bank_cents')::integer; v_ledger integer;
begin
  if v_day is null or v_day > (now() at time zone 'America/Toronto')::date then raise exception 'Choose a day up to today.' using errcode = 'P0001'; end if;
  if v_bank is null then raise exception 'Enter the total the bank shows for that day.' using errcode = 'P0001'; end if;
  select coalesce(sum(amount_cents), 0) into v_ledger from app.payout where status = 'sent' and (sent_at at time zone 'America/Toronto')::date = v_day;
  insert into app.payout_day (day, ledger_cents, bank_cents, matched, note, reconciled_by) values (v_day, v_ledger, v_bank, v_ledger = v_bank, left(p ->> 'note', 300), app.staff_now())
  on conflict (day) do update set ledger_cents = excluded.ledger_cents, bank_cents = excluded.bank_cents, matched = excluded.matched, note = excluded.note, reconciled_by = excluded.reconciled_by, reconciled_at = now();
  if v_ledger <> v_bank then perform app.notify_staff('staff_risk_hold', array['finance'], jsonb_build_object('sale_code', v_day::text, 'device_name', 'Payout day does not match the bank', 'sale_id', ''), 'Payout day ' || v_day || ' does not match the bank', '/staff/payouts?view=days', 'urgent', 'recon:' || v_day); end if;
  perform app.live_bump(array['payouts']);
  return jsonb_build_object('ok', true, 'matched', v_ledger = v_bank, 'ledger_cents', v_ledger);
end $$;

create function app.payouts_list(p jsonb) returns jsonb
language sql stable security definer set search_path = app as $$
  select jsonb_build_object(
    'limit_cents', app.setting_num('payout_finance_limit_cents', 100000), 'me', app.staff_now(),
    'rows', (select coalesce(jsonb_agg(jsonb_build_object('id', y.id, 'sale_id', y.sale_id, 'sale_code', s.code, 'title', s.title, 'kind', y.kind, 'amount_cents', y.amount_cents, 'method', y.method, 'status', y.status,
        'needs_approval', y.needs_approval, 'due_at', y.due_at, 'prepared_by', y.prepared_by, 'prepared_name', (select name from app.staff where id = y.prepared_by), 'approved_name', (select name from app.staff where id = y.approved_by),
        'sent_at', y.sent_at, 'reference', y.reference, 'fail_reason', y.fail_reason, 'note', y.note, 'seller_name', x.name, 'detail', x.payout_detail,
        'blockers', case when y.kind = 'payout' and y.status in ('due', 'failed', 'ready', 'approved') then to_jsonb(app.payout_blockers(y.sale_id)) else '[]'::jsonb end,
        'late', y.status in ('due', 'ready', 'approved') and y.due_at < now() - make_interval(hours => app.setting_num('payout_promise_hours', 24)::integer)) order by y.due_at desc), '[]'::jsonb)
      from (select * from app.payout where case coalesce(p ->> 'view', 'open') when 'sent' then status = 'sent' when 'approve' then status = 'ready' and needs_approval when 'all' then true else status in ('due', 'ready', 'approved', 'failed') end order by due_at desc limit 300) y
      join app.sale s on s.id = y.sale_id left join app.seller x on x.id = y.seller_id),
    'totals', (select jsonb_build_object('due_cents', coalesce(sum(amount_cents) filter (where status in ('due', 'ready', 'approved', 'failed')), 0), 'due_count', count(*) filter (where status in ('due', 'ready', 'approved', 'failed')),
        'to_approve', count(*) filter (where status = 'ready' and needs_approval),
        'sent_today_cents', coalesce(sum(amount_cents) filter (where status = 'sent' and (sent_at at time zone 'America/Toronto')::date = (now() at time zone 'America/Toronto')::date), 0),
        'sent_30d_cents', coalesce(sum(amount_cents) filter (where status = 'sent' and sent_at > now() - interval '30 days'), 0)) from app.payout),
    'days', (select coalesce(jsonb_agg(jsonb_build_object('day', d.day, 'ledger_cents', d.cents, 'count', d.n, 'bank_cents', r.bank_cents, 'matched', r.matched, 'note', r.note) order by d.day desc), '[]'::jsonb)
      from (select (sent_at at time zone 'America/Toronto')::date as day, sum(amount_cents)::integer cents, count(*) n from app.payout where status = 'sent' and sent_at > now() - interval '45 days' group by 1) d left join app.payout_day r on r.day = d.day)) $$;

do $$
declare t text;
begin
  foreach t in array array['document', 'identity_check', 'payout', 'payout_day'] loop
    execute format('alter table app.%I enable row level security', t);
    execute format('revoke all on app.%I from public, anon, authenticated', t);
  end loop;
end $$;
update app.schema_marker set version = 15, applied_at = now();
