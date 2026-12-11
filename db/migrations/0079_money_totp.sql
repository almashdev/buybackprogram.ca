-- 0079 money-out second step for the phone app. The app's phone key is a bearer token, so a payout from the app also needs the
-- staff member's own authenticator code, checked here. One secret per person, set up by an Admin (or the deploy) with
-- app.money_totp_enroll; the table has no browser grant. Each good or refused try is in the audit log, and a code works once.
create table app.money_totp (
  staff_id   uuid primary key references app.staff (id) on delete cascade,
  secret     text not null check (length(secret) between 16 and 128),
  last_step  bigint not null default 0,
  created_at timestamptz not null default now()
);
alter table app.money_totp enable row level security;
revoke all on app.money_totp from public, anon, authenticated, service_role;

create function app.money_totp_get(p_staff uuid) returns jsonb
language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('secret', t.secret, 'last_step', t.last_step) from app.money_totp t join app.staff s on s.id = t.staff_id where t.staff_id = p_staff and s.active $$;

-- Records one try. A good code moves last_step forward once (false when that step was used before), so a code cannot be replayed.
create function app.money_totp_used(p_staff uuid, p_key text, p_step bigint, p_ok boolean) returns boolean
language plpgsql security definer set search_path = app, pg_temp as $$
declare v_ok boolean := false;
begin
  if p_ok then
    update app.money_totp set last_step = p_step where staff_id = p_staff and last_step < p_step;
    v_ok := found;
  end if;
  insert into app.audit_log (actor, action, subject, detail)
  values (p_staff::text, case when v_ok then 'money.elevate' else 'money.elevate_refused' end, 'phone_key', jsonb_build_object('key_id', left(p_key, 64)));
  return v_ok;
end $$;

create function app.money_totp_enroll(p_staff uuid, p_secret text) returns void
language plpgsql security definer set search_path = app, pg_temp as $$
begin
  if not exists (select 1 from app.staff where id = p_staff and active) then raise exception 'That person was not found.' using errcode = 'P0001'; end if;
  insert into app.money_totp (staff_id, secret) values (p_staff, p_secret)
  on conflict (staff_id) do update set secret = excluded.secret, last_step = 0, created_at = now();
  insert into app.audit_log (actor, action, subject, detail) values ('deploy', 'money.totp_set', p_staff::text, '{}'::jsonb);
end $$;

revoke all on function app.money_totp_get(uuid), app.money_totp_used(uuid, text, bigint, boolean), app.money_totp_enroll(uuid, text) from public, anon, authenticated, service_role;
grant execute on function app.money_totp_get(uuid), app.money_totp_used(uuid, text, bigint, boolean) to service_role;

update app.schema_marker set version = 79, applied_at = now();
