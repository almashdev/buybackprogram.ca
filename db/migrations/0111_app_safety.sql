-- 0111: the phone app is safer for staff.
-- 1. Money codes: an Admin, the owner or Finance sets up their own authenticator on the website. Another Admin clears a lost one.
-- 2. A phone has its own limit of calls a minute. A connected assistant keeps the old one.
-- 3. Every staff member makes a phone key for themself. Suspending a person ends their keys at once.
-- 4. An alert is private: a phone that changes hands, and a key that has ended, get no alert of the earlier person.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- ------------------------------------------------------------------ 1. money codes
-- The server has just checked a fresh second step and one right code; p_step is the step of that code, so it works only once.
create function app.money_totp_self(p_staff uuid, p_secret text, p_step bigint) returns void
language plpgsql security definer set search_path = app, pg_temp as $$
begin
  if not exists (select 1 from app.staff where id = p_staff and active and suspended_at is null and (owner or role in ('admin', 'finance'))) then
    raise exception 'Money codes are for Finance and Admins.' using errcode = '42501'; end if;
  if coalesce(p_secret, '') !~ '^[A-Z2-7]{16,128}$' or coalesce(p_step, 0) <= 0 then raise exception 'Start again: the setup code was not valid.' using errcode = 'P0001'; end if;
  insert into app.money_totp (staff_id, secret, last_step) values (p_staff, p_secret, p_step) on conflict (staff_id) do nothing;
  if not found then raise exception 'Your money codes are already set up. Lost the phone? Ask another Admin to clear them on Staff access.' using errcode = 'P0001'; end if;
  insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'money.totp_set', p_staff::text, '{}'::jsonb);
end $$;
-- Never for the Admin's own codes: with that, anyone at an open, freshly confirmed session could swap the authenticator for their own.
create function app.money_totp_clear(p_admin uuid, p_staff uuid) returns void
language plpgsql security definer set search_path = app, pg_temp as $$
begin
  if not exists (select 1 from app.staff where id = p_admin and active and suspended_at is null and (owner or role = 'admin')) then
    raise exception 'Only an Admin can clear money codes.' using errcode = '42501'; end if;
  if p_admin = p_staff then raise exception 'Another Admin must clear your own money codes.' using errcode = 'P0001'; end if;
  delete from app.money_totp where staff_id = p_staff;
  if not found then raise exception 'That person has no money codes.' using errcode = 'P0001'; end if;
  insert into app.audit_log (actor, action, subject, detail) values (p_admin::text, 'money.totp_cleared', p_staff::text, '{}'::jsonb);
end $$;
-- The person's own account page: may they have money codes, and since when. The secret never leaves through here.
create function app.staff_account(p jsonb) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('money', s.owner or s.role in ('admin', 'finance'), 'money_since', t.created_at, 'enabled', app.setting_bool('api_access_enabled', true))
  from app.staff s left join app.money_totp t on t.staff_id = s.id where s.id = app.staff_now() $$;
insert into app.door_route (route, fn, roles, refusal) values ('staff_read:staff_account', 'app.staff_account', null, null);
select pg_temp.patch_fn('app.staff_access_list(jsonb)'::regprocedure, $o$'suspended_at', s.suspended_at,$o$,
  $n$'suspended_at', s.suspended_at, 'money_code', exists (select 1 from app.money_totp t where t.staff_id = s.id),$n$);

-- ------------------------------------------------------------------ 2. calls a minute, per phone
insert into app.setting (key, value, label, grp, is_public) values ('phone_calls_per_minute', '240', 'Calls one phone with the app may make in a minute', 'access', false);
select pg_temp.patch_fn('app.api_keys_list(jsonb)'::regprocedure, $o$'per_minute', app.setting_num('api_calls_per_minute', 60)$o$,
  $n$'per_minute', app.setting_num('api_calls_per_minute', 60), 'phone_per_minute', app.setting_num('phone_calls_per_minute', 240)$n$);
-- p_app: the call came through the app's own API. The image before this one calls it with the hash only.
drop function app.api_auth(text);
create function app.api_auth(p_token_hash text, p_app boolean default false) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare k app.api_key; s app.staff; v_phone boolean; v_free boolean;
begin
  select * into k from app.api_key where token_hash = p_token_hash;
  if k.id is null or k.revoked_at is not null or (k.expires_at is not null and k.expires_at < now()) then return jsonb_build_object('ok', false, 'status', 401, 'message', 'This key is not valid. Connect again or make a new key.'); end if;
  select * into s from app.staff where id = k.staff_id and active and suspended_at is null;
  if s.id is null then return jsonb_build_object('ok', false, 'status', 401, 'message', 'The person this key belongs to no longer has access.'); end if;
  if not app.setting_bool('api_access_enabled', true) then return jsonb_build_object('ok', false, 'status', 403, 'message', 'API access is switched off.'); end if;
  -- a connected assistant works at the connector address, where each change is previewed: never in the app's own API
  if p_app and k.client_id is not null then return jsonb_build_object('ok', false, 'status', 403, 'message', 'A connected assistant cannot use the app. Make a phone key on My account.'); end if;
  v_phone := coalesce(p_app, false);
  if v_phone then v_free := app.rate_limit('phone:' || k.id, app.setting_num('phone_calls_per_minute', 240)::integer, interval '1 minute');
  else v_free := app.rate_limit('api:' || k.id, app.setting_num('api_calls_per_minute', 60)::integer, interval '1 minute'); end if;
  if not v_free then return jsonb_build_object('ok', false, 'status', 429, 'message', 'Too many calls this minute. Wait a little.'); end if;
  update app.api_key set last_used_at = now(), calls = calls + 1 where id = k.id;
  if k.client_id is not null then update app.oauth_client set last_used_at = now() where id = k.client_id; end if;
  -- work in the app is use of the portal: it holds off the suspension for days away
  if v_phone then update app.staff set last_seen_at = now() where id = s.id and (last_seen_at is null or last_seen_at < now() - interval '5 minutes'); end if;
  return jsonb_build_object('ok', true, 'key_id', k.id, 'staff_id', k.staff_id, 'role', case when s.owner then 'admin' else s.role end, 'scope', k.scope, 'name', s.name);
end $$;

-- ------------------------------------------------------------------ 3. a phone key for yourself, and its end
select pg_temp.patch_fn('app.api_token_new(uuid,text,text,text,integer)'::regprocedure, 'where id = p_staff and active;', 'where id = p_staff and active and suspended_at is null;');
-- Not a door route: the door does not know when the second step was passed, the server action does.
create function app.phone_key_new(p_staff uuid, p_label text) returns jsonb language sql security definer set search_path = app, pg_temp as $$
  select app.api_token_new(p_staff, p_label, 'write', null, null) $$;
-- A key for a script, for an Admin. No longer a door route: a key could make a new key with it, so that ending a lost phone's key ended nothing.
delete from app.door_route where route = 'admin_do:api_key_create';
drop function app.api_key_create(jsonb);
create function app.script_key_new(p_staff uuid, p_label text, p_scope text) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
begin
  if not exists (select 1 from app.staff where id = p_staff and active and suspended_at is null and (owner or role = 'admin')) then raise exception 'This is for administrators.' using errcode = '42501'; end if;
  return app.api_token_new(p_staff, p_label, p_scope, null, null);
end $$;
alter table app.push_device add column key_id uuid references app.api_key (id) on delete cascade;
create index push_device_key on app.push_device (key_id) where key_id is not null;
create function app.api_key_ended() returns trigger language plpgsql security definer set search_path = app, pg_temp as $$
begin
  delete from app.push_device where key_id = new.id or key_id is null and staff_id = new.staff_id; -- one registered before this names no key
  return new;
end $$;
create trigger api_key_ended after update of revoked_at on app.api_key for each row when (old.revoked_at is null and new.revoked_at is not null) execute function app.api_key_ended();
create function app.staff_ended() returns trigger language plpgsql security definer set search_path = app, pg_temp as $$
begin
  update app.api_key set revoked_at = now() where staff_id = new.id and revoked_at is null;
  delete from app.push_device where staff_id = new.id;
  return new;
end $$;
create trigger staff_ended after update of active, suspended_at on app.staff for each row
  when (old.active and old.suspended_at is null and (not new.active or new.suspended_at is not null)) execute function app.staff_ended();
update app.api_key k set revoked_at = now() from app.staff s where s.id = k.staff_id and k.revoked_at is null and (not s.active or s.suspended_at is not null);
delete from app.push_device d using app.staff s where s.id = d.staff_id and (not s.active or s.suspended_at is not null);

-- ------------------------------------------------------------------ 4. private alerts
-- The phone is locked first, then the waiting alerts of the earlier person go. An alert being queued at that moment waits for the
-- lock (for key share below), reads the new owner and is not queued.
select pg_temp.patch_fn('app.push_register(jsonb)'::regprocedure, $o$  insert into app.push_device as d (seller_id, staff_id, platform, token, device) values (v_s, case when v_s is null then v_t end, p ->> 'platform', p ->> 'token', $o$,
  $n$  perform 1 from app.push_device where token = p ->> 'token' for update;
  delete from app.push_outbox o using app.push_device x where x.id = o.device_id and x.token = p ->> 'token' and o.status = 'queued'
    and (x.seller_id is distinct from v_s or x.staff_id is distinct from case when v_s is null then v_t end);
  insert into app.push_device as d (key_id, seller_id, staff_id, platform, token, device) values (case when v_s is null then nullif(p ->> 'key_id', '')::uuid end, v_s, case when v_s is null then v_t end, p ->> 'platform', p ->> 'token', $n$);
select pg_temp.patch_fn('app.push_register(jsonb)'::regprocedure, 'on conflict (token) do update set seller_id = excluded.seller_id,', 'on conflict (token) do update set key_id = excluded.key_id, seller_id = excluded.seller_id,');
select pg_temp.patch_fn('app.push_notify(uuid,uuid,text,text,text,text,text,boolean)'::regprocedure, 'and p_topic = any (coalesce(d.topics, v_mine));', 'and p_topic = any (coalesce(d.topics, v_mine)) for key share of d;');
-- by the time it was due: an alert held back for later is not thrown away because it was written long ago
select pg_temp.patch_fn('app.push_result(jsonb)'::regprocedure, $o$where created_at < now() - interval '14 days'$o$, $n$where send_after < now() - interval '14 days'$n$);

revoke all on function app.money_totp_self(uuid, text, bigint), app.money_totp_clear(uuid, uuid), app.staff_account(jsonb), app.api_auth(text, boolean), app.phone_key_new(uuid, text), app.script_key_new(uuid, text, text), app.api_key_ended(), app.staff_ended()
  from public, anon, authenticated, service_role;
grant execute on function app.money_totp_self(uuid, text, bigint), app.money_totp_clear(uuid, uuid), app.api_auth(text, boolean), app.phone_key_new(uuid, text), app.script_key_new(uuid, text, text) to service_role;
update app.schema_marker set version = 111, applied_at = now();
