-- 0105 The seller's side after the quote.
-- 1. How a device was erased is recorded (factory reset checked, drive erased, destroyed), when, and by which role. Until now
--    "wiped" was a tick box with no method. Intake and Admin record it in the grade form, by the device test, or later.
-- 2. The data-wipe certificate: one per sale, made when the sale is paid and every device we bought is erased with its method
--    recorded. It is read live, so a device that is not marked erased is never on one, and a correction shows at once. A public
--    check by its code says whether it is genuine, with no personal data, sale code or device number.
-- 3. The seller's page gets what it needs to say what happens now: the device family, the label file, the day a final offer
--    must be answered by, the day a return ships by, and the get-ready steps the seller has ticked (kept with the sale, because
--    the phone they were ticked on is the phone being erased).
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- ---------------------------------------------------------------- 1. how a device was erased
alter table app.sale_device
  add column wipe_method text check (wipe_method in ('factory_reset', 'drive_erased', 'destroyed')),
  add column wiped_at timestamptz,
  add column wiped_by uuid references app.staff (id) on delete set null,
  add column wiped_role text check (char_length(wiped_role) <= 20),
  add constraint sale_device_wipe_whole check (wipe_method is null or (wiped and wiped_at is not null));
create index sale_device_wiped_by on app.sale_device (wiped_by);
-- The device test has one check for this ("Factory reset done at handover"), so those devices have a known method. A device
-- ticked by hand keeps "erased" with no method: nobody recorded one, so none is made up and it is on no certificate until staff add it.
update app.sale_device d set wipe_method = 'factory_reset', wiped_at = d.graded_at, wiped_by = d.graded_by, wiped_role = (select s.role from app.staff s where s.id = d.graded_by)
  where d.wiped and d.graded_at is not null and d.checklist ? 'device_test';

alter table app.sale add column ready_steps text[] not null default '{}';

-- ---------------------------------------------------------------- 2. the certificate
create table app.wipe_certificate (
  sale_id   uuid primary key references app.sale (id) on delete cascade,
  code      text not null unique check (code ~ '^[0-9A-F]{4}(-[0-9A-F]{4}){3}$'),
  issued_at timestamptz not null default now()
);
alter table app.wipe_certificate enable row level security;
revoke all on app.wipe_certificate from public, anon, authenticated, service_role;

-- What a certificate would say today. "ready" only when the sale is paid, at least one device is certified and none that we bought is left out.
create function app.wipe_view(p_sale uuid) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('sale_code', s.code, 'code', c.code, 'issued_at', c.issued_at,
    'ready', s.status in ('paid_out', 'closed') and coalesce(bool_or(d.wipe_method is not null and not d.missing), false) and not coalesce(bool_or(d.wipe_method is null and not d.missing and d.final_unit_cents is distinct from 0), false),
    'waiting', count(*) filter (where d.wipe_method is null and not d.missing and d.final_unit_cents is distinct from 0),
    'devices', coalesce(jsonb_agg(jsonb_build_object('n', d.n, 'model', d.model_name, 'storage', d.storage, 'id_kind', case when d.imei is not null then 'IMEI' when d.serial is not null then 'Serial' end, 'id_tail', right(coalesce(d.imei, d.serial), 4),
      'method', d.wipe_method, 'at', d.wiped_at, 'role', d.wiped_role) order by d.n) filter (where d.wipe_method is not null and not d.missing), '[]'::jsonb),
    'left_out', coalesce(jsonb_agg(jsonb_build_object('n', d.n, 'model', d.model_name, 'storage', d.storage, 'why', case when d.missing then 'not in the shipment' else 'not bought' end) order by d.n)
      filter (where d.missing or (d.wipe_method is null and d.final_unit_cents = 0)), '[]'::jsonb))
  from app.sale s left join app.wipe_certificate c on c.sale_id = s.id left join app.sale_device d on d.sale_id = s.id where s.id = p_sale group by s.id, c.sale_id $$;

-- Make the certificate when the sale has earned one and tell the seller once. When a bought device is still not erased, Intake gets a To do.
create function app.wipe_certificate_try(p_sale uuid) returns void language plpgsql security definer set search_path = app, pg_temp as $$
declare s app.sale; v jsonb := app.wipe_view(p_sale); v_hex text; v_code text;
begin
  select * into s from app.sale where id = p_sale;
  if s.status not in ('paid_out', 'closed') then return; end if;
  if not (v ->> 'ready')::boolean then
    if (v ->> 'waiting')::integer > 0 then
      insert into app.todo (title, due, priority, source, kind, role, url) values ('Record how ' || s.code || ' was erased', (now() at time zone 'America/Toronto')::date, 2, 'sale_wipe:' || s.id, 'sale', 'intake', '/staff/sales/' || s.id) on conflict do nothing;
      perform app.live_bump(array['todos']);
    end if;
    return;
  end if;
  update app.todo set done_at = now() where source = 'sale_wipe:' || s.id and done_at is null;
  if v ->> 'code' is not null then return; end if;
  v_hex := upper(encode(sha256(convert_to(gen_random_uuid()::text || gen_random_uuid()::text, 'UTF8')), 'hex'));
  v_code := substr(v_hex, 1, 4) || '-' || substr(v_hex, 5, 4) || '-' || substr(v_hex, 9, 4) || '-' || substr(v_hex, 13, 4);
  insert into app.wipe_certificate (sale_id, code) values (s.id, v_code);
  perform app.notify('data_wipe_certificate', app.sale_email(s), app.sale_vars(s) || jsonb_build_object('certificate_code', v_code), 'wipe-certificate:' || s.id);
  perform app.live_bump(array['sales']);
end $$;

-- Intake or Admin record how one device was erased, before or after the payout. An empty method takes the record back.
create function app.intake_wipe(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare d app.sale_device; s app.sale; v_method text := nullif(p ->> 'wipe_method', '');
begin
  select * into d from app.sale_device where id = (p ->> 'device_id')::uuid for update;
  if d.id is null then raise exception 'That device was not found.' using errcode = 'P0001'; end if;
  select * into s from app.sale where id = d.sale_id for update;
  if d.missing or d.graded_at is null then raise exception 'Grade the device first, then record how it was erased.' using errcode = 'P0001'; end if;
  if v_method is not null and v_method not in ('factory_reset', 'drive_erased', 'destroyed') then raise exception 'Choose how it was erased.' using errcode = 'P0001'; end if;
  if v_method = 'destroyed' and s.status not in ('paid_out', 'closed') then raise exception 'A device can be destroyed only after its seller is paid. Until then it may have to go back.' using errcode = 'P0001'; end if;
  -- the same answer again changes nothing, so the date on a certificate stays
  if v_method is not distinct from d.wipe_method then return jsonb_build_object('ok', true); end if;
  if v_method = 'destroyed' and exists (select 1 from app.resale_item r where r.sale_device_id = d.id and r.status in ('listed', 'reserved')) then raise exception 'This device is for sale in the shop. Take it off the shop first.' using errcode = 'P0001'; end if;
  update app.sale_device set wiped = v_method is not null, wipe_method = v_method, wiped_at = case when v_method is not null then now() end, wiped_by = case when v_method is not null then app.staff_now() end,
    wiped_role = case when v_method is not null then app.role_now() end where id = d.id;
  insert into app.audit_log (actor, action, subject, detail) values (app.staff_now()::text, 'device_erased', s.code, jsonb_build_object('device', d.n, 'from', d.wipe_method, 'to', v_method));
  perform app.wipe_certificate_try(s.id);
  perform app.live_bump(array['sales', 'intake']);
  return jsonb_build_object('ok', true);
end $$;
insert into app.door_route (route, fn, roles, refusal) values ('staff_do:intake_wipe', 'app.intake_wipe', array['intake'], 'Recording how a device was erased is for Intake and administrators.');

-- The seller's copy (by the private link) and the public check by code.
create function app.wipe_certificate_copy(p_token text) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select v from (select app.wipe_view(s.id) v from app.sale s join app.wipe_certificate c on c.sale_id = s.id where s.token = p_token and length(p_token) >= 32) x where (v ->> 'ready')::boolean $$;
create function app.wipe_certificate_check(p_code text) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('code', v ->> 'code', 'issued_at', v ->> 'issued_at', 'devices', (select jsonb_agg(e - 'id_tail' - 'id_kind' - 'role' order by (e ->> 'n')::integer) from jsonb_array_elements(v -> 'devices') e))
  from (select app.wipe_view(c.sale_id) v from app.wipe_certificate c where c.code = upper(p_code)) x where (v ->> 'ready')::boolean $$;
revoke all on function app.wipe_view(uuid), app.wipe_certificate_try(uuid), app.intake_wipe(jsonb), app.wipe_certificate_copy(text), app.wipe_certificate_check(text) from public, anon, authenticated, service_role;
grant execute on function app.wipe_certificate_copy(text), app.wipe_certificate_check(text) to service_role;

insert into app.notification_type (code, audience, category, label, notice_title, notice_body, notice_link) values ('data_wipe_certificate', 'seller', 'transactional', 'Data-wipe certificate ready',
  'Your data-wipe certificate is ready', 'Your {device_name} was erased. The certificate says how and when, and has a code anyone can check.', '/account/sales/{sale_id}');

-- Sales already paid whose devices all have a known method get their certificate quietly: no email goes out for an old sale.
insert into app.wipe_certificate (sale_id, code)
  select x.id, substr(x.h, 1, 4) || '-' || substr(x.h, 5, 4) || '-' || substr(x.h, 9, 4) || '-' || substr(x.h, 13, 4)
  from (select s.id, upper(encode(sha256(convert_to(gen_random_uuid()::text || s.token, 'UTF8')), 'hex')) h from app.sale s where s.status in ('paid_out', 'closed') and (app.wipe_view(s.id) ->> 'ready')::boolean) x;

-- The grade form names the method in place of a tick, and a regrade with the same method keeps its date.
select pg_temp.patch_fn('app.intake_grade(jsonb)'::regprocedure, $o$v_final integer; v_other text;$o$, $n$v_final integer; v_other text; v_wipe text := nullif(p ->> 'wipe_method', '');$n$);
select pg_temp.patch_fn('app.intake_grade(jsonb)'::regprocedure, $o$  if v_lock not in ('none', 'activation_lock', 'managed', 'passcode') then$o$, $n$  if not p ? 'wipe_method' then v_wipe := d.wipe_method; end if;
  if v_wipe is not null and v_wipe not in ('factory_reset', 'drive_erased') and v_wipe is distinct from d.wipe_method then raise exception 'Choose how it was erased.' using errcode = 'P0001'; end if;
  if v_wipe is null and coalesce((p ->> 'wiped')::boolean, false) then raise exception 'Say how it was erased: factory reset checked, or drive erased.' using errcode = 'P0001'; end if;
  if v_lock not in ('none', 'activation_lock', 'managed', 'passcode') then$n$);
select pg_temp.patch_fn('app.intake_grade(jsonb)'::regprocedure, $o$wiped = coalesce((p ->> 'wiped')::boolean, false), $o$, $n$wiped = v_wipe is not null, wipe_method = v_wipe, wiped_at = case when v_wipe is null then null when v_wipe = d.wipe_method then d.wiped_at else now() end,
    wiped_by = case when v_wipe is null then null when v_wipe = d.wipe_method then d.wiped_by else app.staff_now() end, wiped_role = case when v_wipe is null then null when v_wipe = d.wipe_method then d.wiped_role else app.role_now() end, $n$);
select pg_temp.patch_fn('app.intake_test_finish(jsonb)'::regprocedure, $o$'wiped', v_wiped, 'note'$o$, $n$'wipe_method', case when v_wiped then 'factory_reset' else '' end, 'note'$n$);

-- Paid: the payout email goes first, then the certificate (or a To do for Intake).
select pg_temp.patch_fn('app.payout_send(jsonb)'::regprocedure, $o$'payout-sent:' || y.id);
  end if;$o$, $n$'payout-sent:' || y.id);
    perform app.wipe_certificate_try(s.id);
  end if;$n$);

-- A destroyed device never goes on sale.
select pg_temp.patch_fn('app.resale_save(jsonb)'::regprocedure, $o$      if exists (select 1 from app.resale_item where sale_device_id = v_dev.id)$o$, $n$      if v_dev.wipe_method = 'destroyed' then raise exception 'That device was destroyed, so it cannot go on sale.' using errcode = 'P0001'; end if;
      if exists (select 1 from app.resale_item where sale_device_id = v_dev.id)$n$);
select pg_temp.patch_fn('app.resale_list(jsonb)'::regprocedure, $o$where d.wiped and d.imei_check = 'clear'$o$, $n$where d.wiped and d.wipe_method is distinct from 'destroyed' and d.imei_check = 'clear'$n$);

-- ---------------------------------------------------------------- 3. what the seller's page and the staff sale page read
select pg_temp.patch_fn('app.sale_view(app.sale)'::regprocedure, $o$'lock_state', d.lock_state, 'missing', d.missing, 'wiped', d.wiped)$o$, $n$'lock_state', d.lock_state, 'missing', d.missing, 'wiped', d.wiped, 'type', (select m.type_id from app.device_model m where m.id = d.model_id))$n$);
select pg_temp.patch_fn('app.sale_view(app.sale)'::regprocedure, $o$select jsonb_build_object('company', $o$, $n$select jsonb_build_object('answer_by', case when s.status = 'final_offer_sent' then s.final_offer_at + make_interval(days => greatest(app.setting_num('final_offer_days', 7)::integer, 1)) end, 'return_due_by', s.return_due_by, 'ready_steps', to_jsonb(s.ready_steps),
    'label_doc', case when s.status = 'label_sent' then (select jsonb_build_object('id', d.id, 'pdf', d.content_type = 'application/pdf') from app.document d where d.sale_id = s.id and d.kind = 'label' and d.purged_at is null order by d.created_at desc limit 1) end,
    'certificate', (select jsonb_build_object('code', c.code, 'issued_at', c.issued_at, 'devices', jsonb_array_length(w.v -> 'devices')) from app.wipe_certificate c, lateral (select app.wipe_view(c.sale_id) v) w where c.sale_id = s.id and (w.v ->> 'ready')::boolean))
    || jsonb_build_object('company', $n$);
select pg_temp.patch_fn('app.sale_get(jsonb)'::regprocedure, $o$'wiped', d.wiped, 'note', d.grade_note,$o$, $n$'wiped', d.wiped, 'wipe_method', d.wipe_method, 'wiped_at', d.wiped_at, 'wiped_by', (select name from app.staff where id = d.wiped_by), 'note', d.grade_note,$n$);
select pg_temp.patch_fn('app.sale_get(jsonb)'::regprocedure, $o$app.sale_row(s) || $o$, $n$app.sale_row(s) || jsonb_build_object('ready_steps', to_jsonb(s.ready_steps), 'certificate', case when s.status in ('paid_out', 'closed') then app.wipe_view(s.id) - 'devices' - 'left_out' end) || $n$);

-- The seller ticks a get-ready step. Only the known steps, and only before the device is with us.
create function app.sale_ready_tick(p_sale uuid, p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v_key text := p ->> 'key'; v_on boolean := coalesce((p ->> 'on')::boolean, false);
begin
  if v_key is null or v_key not in ('back_up', 'sign_out', 'erase', 'sim', 'pack') then raise exception 'That step was not found.' using errcode = 'P0001'; end if;
  update app.sale set ready_steps = array_remove(ready_steps, v_key) || case when v_on then array[v_key] else '{}'::text[] end where id = p_sale and status in ('accepted', 'label_sent', 'dropoff_booked');
  if not found then raise exception 'This sale has moved on, so the steps are closed.' using errcode = 'P0001'; end if;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function app.sale_ready_tick(uuid, jsonb) from public, anon, authenticated, service_role;
select pg_temp.patch_fn('app.seller_act(text,uuid,uuid,text,jsonb)'::regprocedure, $o$    when 'tip' then$o$, $n$    when 'ready' then return app.sale_ready_tick(v, p);
    when 'tip' then$n$);

update app.schema_marker set version = 105, applied_at = now();
