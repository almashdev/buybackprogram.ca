-- Release 4, part 1: the device check and the risk panel, and data retention. An IMEI check provider (adapter with a
-- fake, src/integrations/imei) checks every recorded IMEI for a blacklist, financing and an activation lock where the
-- provider has it; a flagged device is held and nothing is paid until an Admin clears it with a reason. The risk panel
-- lists every hold for Admin and Finance. Retention: what a device that we did not buy leaves behind (IMEI, serial,
-- notes, photos) is cleared after the retention setting; chats, games and AI usage follow their own windows.
-- From CarmaCars risk flags (12) and 0071 purge, adapted: money goes out, so a hold stops a payout.

create or replace function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

insert into app.setting (key, value, label, grp, is_public) values
  ('imei_auto_check', 'true', 'Check every recorded IMEI with the device check provider (when one is connected)', 'risk', false),
  ('not_bought_keep_months', '6', 'Months a device we did not buy keeps its IMEI, serial, notes and photos after the sale ends', 'risk', false),
  ('chat_keep_months', '13', 'Months a closed chat is kept', 'risk', false),
  ('game_keep_months', '13', 'Months a game play is kept (claimed codes stay with their lead)', 'risk', false);

alter table app.sale_device add column check_source text check (check_source in ('staff', 'provider')),
  add column cleared_reason text check (cleared_reason is null or length(cleared_reason) between 5 and 300),
  add column cleared_by uuid references app.staff (id) on delete set null, add column cleared_at timestamptz, add column ids_purged_at timestamptz;
create index sale_device_cleared_by on app.sale_device (cleared_by);
create index sale_device_imei_pending on app.sale_device (imei_checked_at) where imei_check = 'pending' and imei is not null;

-- Clearing a flagged device is an Admin decision with a reason, kept on the device and in the audit log.
select pg_temp.patch_fn('app.imei_check_set(jsonb)'::regprocedure,
  $o$  update app.sale_device set imei_check = v, imei_check_note = left(trim(p ->> 'note'), 300), imei_checked_by = app.staff_now(), imei_checked_at = now() where id = d.id;$o$,
  $n$  if d.imei_check = 'flagged' and v = 'clear' then
    if length(coalesce(trim(p ->> 'reason'), '')) < 5 then raise exception 'Give the reason the hold can be lifted (for example: the owner showed the device is paid off).' using errcode = 'P0001'; end if;
    update app.sale_device set cleared_reason = left(trim(p ->> 'reason'), 300), cleared_by = app.staff_now(), cleared_at = now() where id = d.id;
    insert into app.audit_log (actor, action, subject, detail) values (app.staff_now()::text, 'risk_cleared', d.id::text, jsonb_build_object('reason', left(trim(p ->> 'reason'), 300), 'was', d.imei_check_note));
  end if;
  update app.sale_device set imei_check = v, imei_check_note = left(trim(p ->> 'note'), 300), imei_checked_by = app.staff_now(), imei_checked_at = now(), check_source = 'staff' where id = d.id;$n$);

-- The provider's work list and its answers (the server runs the adapter on the minute tick).
create function app.imei_auto_take(p_limit integer) returns jsonb language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'imei', d.imei)), '[]'::jsonb) from (
    select d.id, d.imei from app.sale_device d join app.sale s on s.id = d.sale_id
    where app.setting_bool('imei_auto_check', true) and d.imei is not null and d.imei_check = 'pending' and not d.missing and s.status in ('received', 'inspected', 'final_offer_sent', 'final_offer_accepted')
      and (d.imei_checked_at is null or d.imei_checked_at < now() - interval '1 hour') order by d.graded_at limit least(greatest(p_limit, 1), 50)) d $$;
create function app.imei_auto_result(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
declare d app.sale_device; v text := p ->> 'result'; v_note text := left(coalesce(nullif(trim(p ->> 'note'), ''), 'Device check provider'), 300);
begin
  select * into d from app.sale_device where id = (p ->> 'id')::uuid for update;
  if d.id is null or d.imei_check <> 'pending' then return jsonb_build_object('ok', false); end if;
  if v = 'retry' then update app.sale_device set imei_checked_at = now() where id = d.id; return jsonb_build_object('ok', true); end if;
  if v not in ('clear', 'flagged') then raise exception 'Unknown check result.' using errcode = 'P0001'; end if;
  update app.sale_device set imei_check = v, imei_check_note = v_note, imei_checked_at = now(), imei_checked_by = null, check_source = 'provider' where id = d.id;
  if v = 'flagged' then
    perform app.notify_staff('staff_risk_hold', array['finance', 'admin'], app.sale_vars((select s from app.sale s where s.id = d.sale_id)), 'A device was flagged on its IMEI check', '/staff/risk', 'urgent', 'imei-flag:' || d.id);
  end if;
  perform app.live_bump(array['sales', 'payouts', 'risk']);
  return jsonb_build_object('ok', true);
end $$;

-- The risk panel: every device on hold or waiting for its check, newest first, with what is known.
create function app.risk_list(p jsonb) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object('rows', coalesce((select jsonb_agg(r order by r ->> 'at' desc) from (
      select jsonb_build_object('device_id', d.id, 'sale_id', s.id, 'sale_code', s.code, 'sale_status', s.status, 'model', d.model_name, 'imei_tail', right(d.imei, 4), 'serial_tail', right(d.serial, 4),
        'check', d.imei_check, 'note', d.imei_check_note, 'source', d.check_source, 'lock', d.lock_state, 'at', coalesce(d.imei_checked_at, d.graded_at), 'cleared_reason', d.cleared_reason, 'cleared_at', d.cleared_at,
        'held_cents', d.final_unit_cents) r
      from app.sale_device d join app.sale s on s.id = d.sale_id
      where (d.imei_check = 'flagged' or (d.imei_check = 'pending' and d.graded_at is not null and not d.missing) or (d.cleared_at > now() - interval '30 days')) and s.status not in ('cancelled')
      order by coalesce(d.imei_checked_at, d.graded_at) desc limit 200) x), '[]'),
    'flagged', (select count(*) from app.sale_device where imei_check = 'flagged'), 'waiting', (select count(*) from app.sale_device where imei_check = 'pending' and graded_at is not null and not missing)) $$;

-- Retention: a device we did not buy (the sale was returned or cancelled) keeps its identifiers, notes and photos for
-- the set months, then they are cleared. A bought device keeps its record (second-hand dealer records). Chats and
-- game plays follow their own windows.
create function app.retention_run() returns jsonb
language plpgsql security definer set search_path = app as $$
declare n_dev integer; n_docs integer; n_chat integer; n_game integer; v_m integer := greatest(app.setting_num('not_bought_keep_months', 6)::integer, 1);
begin
  with x as (update app.sale_device d set imei = null, serial = null, imei_check_note = null, grade_note = null, checklist = '{}'::jsonb, ids_purged_at = now()
    from app.sale s where s.id = d.sale_id and s.status in ('returned', 'cancelled') and d.ids_purged_at is null and coalesce(s.returned_at, s.closed_at, s.updated_at) < now() - make_interval(months => v_m) returning 1)
  select count(*) into n_dev from x;
  with x as (update app.document o set purge_after = now() from app.sale s where s.id = o.sale_id and o.kind in ('device_photo', 'intake_photo', 'label', 'return_label') and o.purged_at is null and o.purge_after is null
    and s.status in ('returned', 'cancelled') and coalesce(s.returned_at, s.closed_at, s.updated_at) < now() - make_interval(months => v_m) returning 1)
  select count(*) into n_docs from x;
  with x as (delete from app.chat where closed_at < now() - make_interval(months => greatest(app.setting_num('chat_keep_months', 13)::integer, 1)) returning 1) select count(*) into n_chat from x;
  with x as (delete from app.game_play where played_at < now() - make_interval(months => greatest(app.setting_num('game_keep_months', 13)::integer, 1)) and claimed_at is null returning 1) select count(*) into n_game from x;
  insert into app.audit_log (actor, action, subject, detail) values ('system', 'retention_run', 'nightly', jsonb_build_object('devices', n_dev, 'files', n_docs, 'chats', n_chat, 'games', n_game));
  return jsonb_build_object('devices', n_dev, 'files', n_docs, 'chats', n_chat, 'games', n_game);
end $$;

select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure,
  $o$  if (p_name like 'payout%' or p_name like 'identity%')$o$,
  $n$  if p_name like 'risk%' and v_role not in ('admin', 'finance') then raise exception 'This is for Finance and administrators.' using errcode = '42501'; end if;
  if (p_name like 'payout%' or p_name like 'identity%')$n$);
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure,
  $o$    when 'staff_read:business_list' then return app.business_list(p);$o$,
  $n$    when 'staff_read:business_list' then return app.business_list(p);
    when 'staff_read:risk_list' then return app.risk_list(p);$n$);

revoke all on function app.imei_auto_take(integer), app.imei_auto_result(jsonb), app.risk_list(jsonb), app.retention_run() from public, anon, authenticated;
grant execute on function app.imei_auto_take(integer), app.imei_auto_result(jsonb), app.retention_run() to service_role;
update app.schema_marker set version = 38, applied_at = now();
