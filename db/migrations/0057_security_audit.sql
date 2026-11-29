-- Security audit of 2026-11-20 (docs/security/AUDIT-2026-11-20.md): the fixes that live in the database.
--   1. Signing an offer no longer rewrites the payout details of an account that already has them (a payout could be
--      redirected by signing another sale under that account's email address).
--   2. A wrong sign-in code is counted: the count was rolled back with the refusal, so a code could be guessed without end.
--   3. The seller's private link (it accepts offers and signs) is given to Admin and Sales only, not to every staff role.
--   4. Actions the hub runs for a person go through the door, so they keep that person's role and stop when suspended.
--   5. A photo is filed only under a device of its own sale.
--   6. Email addresses are compared in one normal form (NFKC, lower case) at sign-up, sign-in, reset and Google sign-in.
--   7. Self-test screenshots (they show the IMEI) follow the retention rule of the other device photos.

create or replace function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- ------------------------------------------------------------------ 1. payout details of an existing account
-- the sale's own address decides whose account it is; a typed address counts only when the sale has none
select pg_temp.patch_fn('app.sale_accept(uuid, jsonb, text)'::regprocedure,
  $$v_email := coalesce(nullif(lower(trim(p ->> 'email')), ''), app.sale_email(s));$$,
  $$v_email := coalesce(app.sale_email(s), nullif(app.email_norm(p ->> 'email'), ''));$$);
select pg_temp.patch_fn('app.sale_accept(uuid, jsonb, text)'::regprocedure,
  $$  update app.seller set name = v_name, address = jsonb_build_object($$,
  $$  -- an account that already has payout details keeps them unless its own signed-in seller is signing
  if v_seller::text is distinct from coalesce(p ->> '_signed_in_seller', '') and exists (select 1 from app.seller x where x.id = v_seller and x.payout_method is not null
        and (x.payout_method is distinct from v_method or x.payout_detail is distinct from (select case v_method when 'cheque' then v_addr when 'cash' then null else v_detail end))) then
    insert into app.audit_log (actor, action, subject, detail) values ('seller', 'payout_details_change_refused', s.code, jsonb_build_object('seller_id', v_seller, 'ip_key', left(p ->> 'ip_key', 64)));
    raise exception 'This email address already has an account with saved payout details. Choose the same way to be paid, or sign in to your account, change it there and accept from your account.' using errcode = 'P0001';
  end if;
  update app.seller set name = v_name, address = jsonb_build_object($$);
-- only the database says who is signed in: a caller's own "_signed_in_seller" is dropped
select pg_temp.patch_fn('app.seller_act(text, uuid, uuid, text, jsonb)'::regprocedure,
  $$when 'accept' then return app.sale_accept(v, p, 'seller');$$,
  $$when 'accept' then return app.sale_accept(v, (p - '_signed_in_seller') || case when p_token is null and p_seller is not null then jsonb_build_object('_signed_in_seller', p_seller) else '{}'::jsonb end, 'seller');$$);

-- ------------------------------------------------------------------ 6. one normal form for email addresses
create function app.email_norm(p text) returns text language sql immutable set search_path = '' as $$ select lower(normalize(trim(p), NFKC)) $$;
select pg_temp.patch_fn('app.seller_for(text, text, text)'::regprocedure, $$v_email text := lower(trim(p_email));$$, $$v_email text := app.email_norm(p_email);$$);
select pg_temp.patch_fn('app.seller_for_email(text)'::regprocedure,
  $$select coalesce((select id from app.seller where email = lower(trim(p_email)) and deleted_at is null), (select a.seller_id from app.seller_alias a join app.seller s on s.id = a.seller_id where a.email = lower(trim(p_email)) and s.deleted_at is null))$$,
  $$select coalesce((select id from app.seller where email = app.email_norm(p_email) and deleted_at is null), (select a.seller_id from app.seller_alias a join app.seller s on s.id = a.seller_id where a.email = app.email_norm(p_email) and s.deleted_at is null))$$);
select pg_temp.patch_fn('app.seller_oauth(jsonb)'::regprocedure, $$v_email text := lower(trim(p ->> 'email'));$$, $$v_email text := app.email_norm(p ->> 'email');$$);

-- ------------------------------------------------------------------ 2. a wrong sign-in code is counted
-- The answer is null for a wrong code (the count is kept); the app says "not right". A raise would undo the count.
select pg_temp.patch_fn('app.phone_code_verify(text, text)'::regprocedure,
  $$    raise exception 'That code is not right. Check the text and try again.' using errcode = 'P0001';$$,
  $$    return null;$$);

-- ------------------------------------------------------------------ 3. the seller's private link
select pg_temp.patch_fn('app.sale_get(jsonb)'::regprocedure,
  $$jsonb_build_object('token', s.token, 'bonus_cents'$$,
  $$jsonb_build_object('token', case when app.role_now() in ('admin', 'sales') then s.token end, 'bonus_cents'$$);

-- ------------------------------------------------------------------ 4. hub actions keep the person's role
create or replace function app.internal_action(p_staff uuid, p_action text, p_target jsonb, p_params jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare v jsonb := coalesce(p_params, '{}'::jsonb) || jsonb_build_object('id', p_target ->> 'id');
begin
  insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'hub_action', p_action, jsonb_build_object('target', p_target ->> 'id'));
  case p_action
    when 'todo.close' then return app.door(p_staff, 'aal2', 'staff_do', 'todo_close', v);
    when 'todo.assign' then return app.door(p_staff, 'aal2', 'admin_do', 'todo_assign', v);
    when 'todo.snooze' then return app.door(p_staff, 'aal2', 'staff_do', 'todo_snooze', v);
    when 'lead.assign' then return app.door(p_staff, 'aal2', 'admin_do', 'lead_assign', v);
    when 'lead.note' then return app.door(p_staff, 'aal2', 'staff_do', 'lead_note_add', v || jsonb_build_object('body', p_params ->> 'note', 'kind', 'note'));
    when 'lead.status' then return app.door(p_staff, 'aal2', 'staff_do', 'lead_set_status', v);
    when 'order.note' then return app.door(p_staff, 'aal2', 'staff_do', 'sale_note_add', v || jsonb_build_object('body', p_params ->> 'note'));
    else raise exception 'That action is not available.' using errcode = 'P0001';
  end case;
end $$;

-- ------------------------------------------------------------------ 5. a photo is filed under a device of its own sale
select pg_temp.patch_fn('app.document_add(jsonb)'::regprocedure,
  $$  if v_staff is null and v_kind not in ('id_front', 'id_back', 'device_photo', 'test_shot') then$$,
  $$  if nullif(p ->> 'device_id', '') is not null then
    if (p ->> 'device_id') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then raise exception 'That device was not found.' using errcode = 'P0001'; end if;
    if not exists (select 1 from app.sale_device where id = (p ->> 'device_id')::uuid and sale_id = s.id) then raise exception 'That device is not on this sale.' using errcode = 'P0001'; end if;
  end if;
  if v_staff is null and v_kind not in ('id_front', 'id_back', 'device_photo', 'test_shot') then$$);

-- ------------------------------------------------------------------ 7. self-test screenshots follow the photo retention rule
select pg_temp.patch_fn('app.retention_run()'::regprocedure,
  $$o.kind in ('device_photo', 'intake_photo', 'label', 'return_label')$$,
  $$o.kind in ('device_photo', 'intake_photo', 'label', 'return_label', 'test_shot')$$);

revoke all on function app.email_norm(text) from public, anon, authenticated;

update app.schema_marker set version = 57, applied_at = now();
