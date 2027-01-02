-- 0173_staff_list: staff access follows the hub's list (platform REQ-150). See docs/changes. Tests: db/tests/99_app_safety.sql.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void
language plpgsql as $$
declare
  d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then
    raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120);
  end if;
  execute replace(d, p_old, p_new);
end $$;

-- The hub's word on a person: role, name, and active or ended. Their row is made at the first sign-in, so somebody who never signed in
-- gets no work and no email. A role this business does not have opens nothing. A pause for days away (suspended_at) is not touched.
-- The hub counts mv up with every change: a message with a lower one is old and is skipped.
alter table app.staff add column hub_mv integer;
create function app.staff_sync(p jsonb) returns boolean language plpgsql security definer set search_path = app, pg_temp as $$
declare v_id uuid := (p ->> 'staff_id')::uuid; v_on boolean := p ->> 'status' = 'active' and coalesce(p ->> 'role', '') in ('admin', 'sales', 'intake', 'finance'); v_mv integer := (p ->> 'mv')::integer; s app.staff;
begin
  if v_id is null or coalesce(p ->> 'status', '') not in ('active', 'ended') then raise exception 'The staff id and the status, active or ended, are needed.' using errcode = '22023'; end if;
  select * into s from app.staff where id = v_id for update;
  if s.id is null then return false; end if;
  if v_mv < s.hub_mv then return true; end if;
  update app.staff set active = v_on, hub_mv = coalesce(v_mv, hub_mv) where id = v_id;
  if v_on then
    update app.staff set role = p ->> 'role', name = coalesce(left(nullif(btrim(p ->> 'name'), ''), 120), name), email = coalesce(lower(nullif(btrim(p ->> 'email'), '')), email) where id = v_id;
  end if;
  if not v_on then perform app.staff_sessions_end(v_id); end if;
  if s.active is distinct from v_on or (v_on and s.role is distinct from p ->> 'role') then
    insert into app.audit_log (actor, action, subject, detail) values ('hub', 'staff_sync', v_id::text, jsonb_build_object('active', v_on, 'role', p ->> 'role', 'before', s.role));
  end if;
  return true;
end $$;
-- Every session of one person ends: the website (each was started by a sign-in, which is on the log), and the keys of the app and the
-- assistant, which take their phones off the alerts with them (0111).
-- With a moment (a new authenticator), only those from before it.
create function app.staff_sessions_end(p_staff uuid, p_before timestamptz default null) returns void language sql security definer set search_path = app, pg_temp as $$
  insert into app.revoked_sessions (sid, reason)
  select distinct detail ->> 'sid', 'hub' from app.audit_log where actor = p_staff::text and action = 'sign_in' and detail ->> 'sid' is not null and at > now() - interval '40 days' and at <= coalesce(p_before, now()) on conflict (sid) do nothing;
  update app.api_key set revoked_at = now() where staff_id = p_staff and revoked_at is null and created_at <= coalesce(p_before, now());
  delete from app.push_device where staff_id = p_staff and created_at <= coalesce(p_before, now()); $$;

-- files, phone alerts and bug reports: for active staff whose access is not paused, as at the door
select pg_temp.patch_fn('app.document_open(uuid,uuid,uuid,text)'::regprocedure, 'where id = p_staff and active;', 'where id = p_staff and active and suspended_at is null;');
select pg_temp.patch_fn('app.push_register(jsonb)'::regprocedure, $o$  if v_who is null then raise$o$, $n$  if v_who is null or (v_s is null and not exists (select 1 from app.staff where id = v_t and active and suspended_at is null)) then raise$n$);
select pg_temp.patch_fn('app.bug_report_staff(uuid)'::regprocedure, 'where s.id = p_by and s.active', 'where s.id = p_by and s.active and s.suspended_at is null');

revoke all on function app.staff_sync(jsonb), app.staff_sessions_end(uuid, timestamptz) from public, anon, authenticated;
grant execute on function app.staff_sync(jsonb), app.staff_sessions_end(uuid, timestamptz) to service_role;

update app.schema_marker set version = 173, applied_at = now();
