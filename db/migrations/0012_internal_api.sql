-- BuyBack 0012: what the Almash hub reads and does (internal API v1), staff sign-in records and the break-glass admin.
-- Ported from the hub contract (spec section 7) and CarmaCars 0470_person_roles. Changed: the work item kind is "sale"
-- (none exist before release 2, so /orders is an empty list and money is zero); customers are the people on leads.

-- Lists for the hub, newest first, one page: p_limit + 1 rows after the cursor (at, id).
create function app.internal_list(p_what text, p_limit integer, p_after_at timestamptz, p_after_id text, p jsonb default '{}'::jsonb) returns jsonb
language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(row order by at desc, id desc), '[]'::jsonb) from (
    select * from (
      select t.created_at at, t.id::text id, jsonb_build_object('id', t.id, 'kind', t.kind, 'title', t.title, 'detail', t.detail,
        'priority', case t.priority when 1 then 'high' when 3 then 'low' else 'normal' end, 'due_at', t.due::timestamptz, 'role', t.role, 'assignee_staff_id', t.assignee,
        'status', case when t.done_at is not null then 'done' when t.snoozed_until > now() then 'snoozed' else 'open' end, 'url', t.url, 'opened_at', t.created_at, 'closed_at', t.done_at) row
      from app.todo t where p_what = 'todos' and ((p ->> 'status') is distinct from 'open' or (t.done_at is null and (t.snoozed_until is null or t.snoozed_until < now())))
      union all
      select c.since, c.code, jsonb_build_object('id', c.code, 'severity', case when c.ok then 'info' else 'high' end, 'title', c.name, 'detail', c.detail, 'role', 'admin', 'url', '/admin/health',
        'raised_at', c.since, 'cleared_at', case when c.ok then c.since end)
      from app.site_check c where p_what = 'alerts' and (not c.ok or (p ->> 'open') is distinct from '1')
      union all
      select a.at, a.id::text, jsonb_build_object('id', a.id::text, 'at', a.at, 'actor_staff_id', case when a.actor ~ '^[0-9a-f-]{36}$' then a.actor end,
        'actor_label', coalesce((select s.name from app.staff s where s.id::text = a.actor), 'System'), 'verb', a.kind, 'object_kind', split_part(a.kind, '.', 1),
        'object_id', coalesce(nullif(regexp_replace(coalesce(a.url, ''), '^.*/', ''), ''), '-'), 'summary', a.summary, 'url', a.url)
      from app.activity a where p_what = 'activity'
      union all
      select l.created_at, l.id::text, jsonb_build_object('id', l.id, 'created_at', l.created_at, 'status', l.status, 'source', l.source, 'name', l.name, 'has_email', l.email is not null, 'has_phone', l.phone is not null,
        'assignee_staff_id', l.owner_id, 'last_contact_at', l.last_contact_at, 'next_step', l.next_step, 'value_cents', l.value_cents, 'currency', 'CAD', 'customer_id', null, 'url', '/staff/leads/' || l.id)
      from app.lead l where p_what = 'leads' and l.status <> 'spam'
      union all
      select coalesce(s.last_sign_in_at, s.created_at), s.id::text, jsonb_build_object('staff_id', s.id, 'role', s.role, 'functions', jsonb_build_array(s.role), 'last_active_at', s.last_sign_in_at,
        'open_todos', (select count(*) from app.todo t where t.assignee = s.id and t.done_at is null), 'on_shift', coalesce(s.last_sign_in_at > now() - interval '12 hours', false))
      from app.staff s where p_what = 'staff' and s.active
      union all
      select l.updated_at, l.id::text, jsonb_build_object('id', l.id, 'kind', 'lead', 'name', l.name, 'email', l.email, 'email_verified', false, 'phone', l.phone, 'phone_verified', false, 'updated_at', l.updated_at, 'deleted', false)
      from app.lead l where p_what = 'customers' and l.status <> 'spam'
    ) u where p_after_at is null or (u.at, u.id) < (p_after_at, p_after_id)
    order by at desc, id desc limit least(greatest(p_limit, 1), 200) + 1
  ) x $$;

create function app.internal_counts() returns jsonb
language sql stable security definer set search_path = app as $$
  select jsonb_build_object('leads_open', (select count(*) from app.lead where status in ('new', 'contacted', 'qualified', 'quoted')), 'leads_unassigned', (select count(*) from app.lead where owner_id is null and status = 'new'),
    'todos_open', (select count(*) from app.todo where done_at is null), 'alerts_open', (select count(*) from app.site_check where not ok), 'orders_open', 0,
    'quotes_today', (select count(*) from app.quote where created_at >= date_trunc('day', now() at time zone 'America/Toronto') at time zone 'America/Toronto')) $$;

-- A staff action sent by the hub on a person's behalf. The person must be active here; each action keeps its own rules.
create function app.internal_action(p_staff uuid, p_action text, p_target jsonb, p_params jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
declare v_role text; v jsonb := coalesce(p_params, '{}'::jsonb) || jsonb_build_object('id', p_target ->> 'id');
begin
  select role into v_role from app.staff where id = p_staff and active;
  if v_role is null then raise exception 'You do not have access.' using errcode = '42501'; end if;
  perform set_config('app.staff_id', p_staff::text, true);
  perform set_config('app.staff_role', v_role, true);
  insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'hub_action', p_action, jsonb_build_object('target', p_target ->> 'id'));
  case p_action
    when 'todo.close' then return app.todo_close(v);
    when 'todo.assign' then return app.todo_assign(v);
    when 'todo.snooze' then return app.todo_snooze(v);
    when 'lead.assign' then return app.lead_assign(v);
    when 'lead.note' then return app.lead_note_add(v || jsonb_build_object('body', p_params ->> 'note', 'kind', 'note'));
    when 'lead.status' then return app.lead_set_status(v);
    when 'order.note' then raise exception 'There are no sales to note yet.' using errcode = 'P0001';
    else raise exception 'That action is not available.' using errcode = 'P0001';
  end case;
end $$;

-- Hub sign-in: the verified assertion's person is recorded (or updated) here. An unknown role never gets in.
create function app.staff_sign_in(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
begin
  if p ->> 'role' not in ('admin', 'sales', 'intake', 'finance') then raise exception 'That role has no access here.' using errcode = '42501'; end if;
  insert into app.staff (id, email, name, role, owner, active, last_sign_in_at) values ((p ->> 'id')::uuid, lower(p ->> 'email'), p ->> 'name', p ->> 'role', coalesce((p ->> 'owner')::boolean, false), true, now())
  on conflict (id) do update set email = excluded.email, name = excluded.name, role = excluded.role, owner = excluded.owner, active = true, last_sign_in_at = now();
  insert into app.audit_log (actor, action, subject, detail) values (p ->> 'id', 'sign_in', 'sso', jsonb_build_object('role', p ->> 'role', 'sid', p ->> 'sid'));
  return jsonb_build_object('ok', true);
end $$;
-- Checked on every staff request: a revoked session or a suspended person is out at once.
create function app.session_ended(p_sid text, p_staff uuid) returns boolean
language sql stable security definer set search_path = app as $$
  select exists (select 1 from app.revoked_sessions where sid = p_sid) or not exists (select 1 from app.staff where id = p_staff and active) $$;
create function app.session_revoke(p_sid text, p_reason text) returns void
language sql security definer set search_path = app as $$
  insert into app.revoked_sessions (sid, reason) values (p_sid, left(p_reason, 200)) on conflict (sid) do nothing $$;
create function app.staff_suspend(p_staff uuid, p_active boolean) returns void
language plpgsql security definer set search_path = app as $$
begin
  update app.staff set active = p_active where id = p_staff;
  insert into app.audit_log (actor, action, subject, detail) values ('hub', case when p_active then 'staff_restored' else 'staff_suspended' end, p_staff::text, '{}'::jsonb);
end $$;

-- Break-glass (hub unreachable): the server checks the password and code, this records every try and opens the door
-- for the one local admin. Off unless enabled by the deploy switch.
create function app.local_admin_read() returns jsonb
language sql stable security definer set search_path = app as $$
  select jsonb_build_object('enabled', enabled, 'password_hash', password_hash, 'totp_secret', totp_secret) from app.local_admin $$;
create function app.local_admin_used(p_ok boolean, p_sid text) returns uuid
language plpgsql security definer set search_path = app as $$
declare v_id uuid := '00000000-0000-4000-8000-00000000b6b6';
begin
  insert into app.audit_log (actor, action, subject, detail) values ('local_admin', case when p_ok then 'break_glass_sign_in' else 'break_glass_refused' end, 'sign_in', jsonb_build_object('sid', p_sid));
  if not p_ok then return null; end if;
  insert into app.staff (id, email, name, role, owner, active, last_sign_in_at) values (v_id, 'local-admin@buybackprogram.ca', 'Local admin (break-glass)', 'admin', false, true, now())
  on conflict (id) do update set active = true, last_sign_in_at = now();
  perform app.emit('auth.break_glass', 'staff', v_id::text, '{}'::jsonb, 'Break-glass admin sign-in used', '/admin/health');
  return v_id;
end $$;
create function app.local_admin_set(p_hash text, p_totp text, p_enabled boolean) returns void
language plpgsql security definer set search_path = app as $$
begin
  update app.local_admin set password_hash = coalesce(p_hash, password_hash), totp_secret = coalesce(p_totp, totp_secret), enabled = p_enabled, updated_at = now() where id;
  insert into app.audit_log (actor, action, subject, detail) values ('deploy', 'break_glass_set', 'local_admin', jsonb_build_object('enabled', p_enabled));
end $$;

-- Idempotency for hub actions: the same key within 24 hours returns the first answer.
create table app.idempotency (
  key      text primary key,
  answer   jsonb not null,
  until_at timestamptz not null
);
alter table app.idempotency enable row level security;
revoke all on app.idempotency from public, anon, authenticated;
create function app.idem_get(p_key text) returns jsonb language sql stable security definer set search_path = app as $$
  select answer from app.idempotency where key = p_key and until_at > now() $$;
create function app.idem_put(p_key text, p_answer jsonb, p_ttl integer) returns void language sql security definer set search_path = app as $$
  insert into app.idempotency (key, answer, until_at) values (p_key, p_answer, now() + make_interval(secs => p_ttl)) on conflict (key) do nothing $$;
-- Housekeeping for the daily tick.
create function app.purge_small() returns void language plpgsql security definer set search_path = app as $$
begin
  delete from app.idempotency where until_at < now();
  delete from app.sso_jti where expires_at < now();
  perform app.rate_limit_purge();
  delete from app.visitor_signal where at < now() - interval '13 months';
  delete from app.visitor_session where last_at < now() - interval '13 months';
end $$;

revoke all on function app.internal_list(text, integer, timestamptz, text, jsonb), app.internal_counts(), app.internal_action(uuid, text, jsonb, jsonb), app.staff_sign_in(jsonb), app.session_ended(text, uuid),
  app.session_revoke(text, text), app.staff_suspend(uuid, boolean), app.local_admin_read(), app.local_admin_used(boolean, text), app.local_admin_set(text, text, boolean), app.idem_get(text), app.idem_put(text, jsonb, integer), app.purge_small()
  from public, anon, authenticated;
grant execute on function app.internal_list(text, integer, timestamptz, text, jsonb), app.internal_counts(), app.internal_action(uuid, text, jsonb, jsonb), app.staff_sign_in(jsonb), app.session_ended(text, uuid),
  app.session_revoke(text, text), app.staff_suspend(uuid, boolean), app.local_admin_read(), app.local_admin_used(boolean, text), app.idem_get(text), app.idem_put(text, jsonb, integer), app.purge_small() to service_role;
update app.schema_marker set version = 12, applied_at = now();
