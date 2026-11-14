-- 0025 An Admin shows a lead's phone to one salesperson, lead by lead (from CarmaCars 2870_r46_lead_phone_unlock,
-- adapted: here Sales see a number in full only on a lead they hold, mig 0009).
--   app.lead_phone_unlock     one row per unlock: the lead, the salesperson, the number at that moment, who, when and
--                             why, and when, by whom and why it was hidden again
--   app.phone_unlocked_for    the one rule: an unlock still on, for a lead whose phone is still that number
--   lead_row, lead_call_target the full number (and the Call button) for that person only; every other number stays masked
--   reassignment              when the lead goes to someone else, every other unlock on it is hidden by itself
--   admin_do lead_phone_unlock {id, to, reason?}: Admin only, audited, a bell alert to the salesperson, closes their ask
--   admin_do lead_phone_hide   {id, to}: Admin only, audited
--   staff_do lead_phone_ask    {id}: Sales, "Ask an Admin to show the number": one Admin to-do per lead
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void
language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

create table app.lead_phone_unlock (
  id          uuid primary key default gen_random_uuid(),
  lead_id     uuid not null references app.lead (id) on delete cascade,
  staff_id    uuid not null references app.staff (id) on delete cascade,
  number      text not null,
  reason      text check (reason is null or length(reason) <= 300),
  unlocked_by uuid references app.staff (id) on delete set null,
  unlocked_at timestamptz not null default now(),
  hidden_at   timestamptz,
  hidden_by   uuid references app.staff (id) on delete set null,
  hidden_why  text check (hidden_why is null or hidden_why in ('admin', 'reassigned'))
);
create unique index lead_phone_unlock_one_on on app.lead_phone_unlock (lead_id, staff_id) where hidden_at is null;
create index lead_phone_unlock_staff on app.lead_phone_unlock (staff_id) where hidden_at is null;
create index lead_phone_unlock_unlocked_by on app.lead_phone_unlock (unlocked_by) where unlocked_by is not null;
create index lead_phone_unlock_hidden_by on app.lead_phone_unlock (hidden_by) where hidden_by is not null;
alter table app.lead_phone_unlock enable row level security;

create function app.phone_unlocked_for(p_staff uuid, p_lead uuid) returns boolean
language sql stable security definer set search_path = app, pg_temp as $$
  select p_staff is not null and exists (select 1 from app.lead_phone_unlock u join app.lead l on l.id = u.lead_id
    where u.lead_id = p_lead and u.staff_id = p_staff and u.hidden_at is null and l.phone is not distinct from u.number) $$;

-- the lead rows: the full number for an unlocked person, the ask state, and for an Admin who sees it and to whom it can go
select pg_temp.patch_fn('app.lead_row(app.lead)'::regprocedure,
  $o$'phone', case when app.role_now() = 'admin' or l.owner_id = app.staff_now() then l.phone else app.mask_phone(l.phone) end,$o$,
  $n$'phone', case when app.role_now() = 'admin' or l.owner_id = app.staff_now() or app.phone_unlocked_for(app.staff_now(), l.id) then l.phone else app.mask_phone(l.phone) end,
    'phone_unlocked', app.phone_unlocked_for(app.staff_now(), l.id),
    'phone_ask_open', exists (select 1 from app.todo t where t.source = 'lead_phone_ask:' || l.id || ':' || app.staff_now() and t.done_at is null),
    'phone_unlocks', case when app.role_now() = 'admin' then (select coalesce(jsonb_agg(jsonb_build_object('staff_id', u.staff_id, 'name', s.name, 'since', u.unlocked_at,
      'by', (select name from app.staff b where b.id = u.unlocked_by), 'reason', u.reason) order by u.unlocked_at), '[]'::jsonb)
      from app.lead_phone_unlock u join app.staff s on s.id = u.staff_id where u.lead_id = l.id and u.hidden_at is null) end,
    'phone_people', case when app.role_now() = 'admin' and l.phone is not null then (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name) order by (s.id = l.owner_id) desc, s.name), '[]'::jsonb)
      from app.staff s where s.active and s.role = 'sales' and not s.owner) end,$n$);
select pg_temp.patch_fn('app.lead_call_target(jsonb)'::regprocedure,
  $o$if app.role_now() <> 'admin' and l.owner_id is distinct from app.staff_now() then$o$,
  $n$if app.role_now() <> 'admin' and l.owner_id is distinct from app.staff_now() and not app.phone_unlocked_for(app.staff_now(), l.id) then$n$);

create function app.lead_phone_unlock(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare l app.lead; v_to uuid := nullif(p ->> 'to', '')::uuid; v_name text;
begin
  select * into l from app.lead where id = (p ->> 'id')::uuid;
  if l.id is null then raise exception 'That lead was not found.' using errcode = 'P0001'; end if;
  if l.phone is null then raise exception 'This lead has no phone number.' using errcode = 'P0001'; end if;
  v_to := coalesce(v_to, l.owner_id);
  select name into v_name from app.staff where id = v_to and active and role = 'sales';
  if v_name is null then raise exception 'Choose a Sales person to show the number to.' using errcode = 'P0001'; end if;
  insert into app.lead_phone_unlock (lead_id, staff_id, number, reason, unlocked_by) values (l.id, v_to, l.phone, nullif(trim(p ->> 'reason'), ''), app.staff_now())
  on conflict (lead_id, staff_id) where hidden_at is null do update set number = excluded.number, reason = excluded.reason, unlocked_by = excluded.unlocked_by, unlocked_at = now();
  update app.todo set done_at = now() where source = 'lead_phone_ask:' || l.id || ':' || v_to and done_at is null;
  insert into app.alert (staff_id, code, tier, title, url, grp) values (v_to, 'lead_phone_shown', 'normal', 'An Admin showed you the phone number of ' || coalesce(l.name, 'a lead'), '/staff/leads/' || l.id, 'leads');
  insert into app.audit_log (actor, action, subject, detail) values (coalesce(app.staff_now()::text, 'system'), 'lead_phone_unlock', l.id::text, jsonb_build_object('to', v_to, 'reason', p ->> 'reason'));
  perform app.live_bump(array['leads']);
  return jsonb_build_object('ok', true, 'to', v_name);
end $$;
create function app.lead_phone_hide(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare n integer;
begin
  update app.lead_phone_unlock set hidden_at = now(), hidden_by = app.staff_now(), hidden_why = 'admin'
  where lead_id = (p ->> 'id')::uuid and staff_id = (p ->> 'to')::uuid and hidden_at is null;
  get diagnostics n = row_count;
  if n = 0 then raise exception 'That number is not shown to this person.' using errcode = 'P0001'; end if;
  insert into app.audit_log (actor, action, subject, detail) values (coalesce(app.staff_now()::text, 'system'), 'lead_phone_hide', p ->> 'id', jsonb_build_object('to', p ->> 'to'));
  perform app.live_bump(array['leads']);
  return jsonb_build_object('ok', true);
end $$;
create function app.lead_phone_ask(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare l app.lead; v_me uuid := app.staff_now();
begin
  select * into l from app.lead where id = (p ->> 'id')::uuid;
  if l.id is null or not app.lead_visible(l.owner_id, l.status) then raise exception 'That lead was not found.' using errcode = 'P0001'; end if;
  if l.phone is null then raise exception 'This lead has no phone number.' using errcode = 'P0001'; end if;
  if l.owner_id = v_me or app.phone_unlocked_for(v_me, l.id) then raise exception 'You can already see this number.' using errcode = 'P0001'; end if;
  if not exists (select 1 from app.todo where source = 'lead_phone_ask:' || l.id || ':' || v_me and done_at is null) then
    insert into app.todo (title, kind, role, source, url, detail, priority)
    values ((select name from app.staff where id = v_me) || ' asks to see the phone number of ' || coalesce(l.name, 'a lead'), 'task', 'admin', 'lead_phone_ask:' || l.id || ':' || v_me,
      '/staff/leads/' || l.id, nullif(trim(p ->> 'reason'), ''), 2);
  end if;
  perform app.live_bump(array['todos']);
  return jsonb_build_object('ok', true);
end $$;

-- reassignment: an unlock never carries to the new person
create function app.lead_phone_unlock_reassigned() returns trigger
language plpgsql security definer set search_path = app, pg_temp as $$
begin
  update app.lead_phone_unlock set hidden_at = now(), hidden_why = 'reassigned'
  where lead_id = new.id and hidden_at is null and staff_id is distinct from new.owner_id;
  return new;
end $$;
create trigger lead_phone_unlock_reassigned after update of owner_id on app.lead for each row
  when (old.owner_id is distinct from new.owner_id and new.owner_id is not null) execute function app.lead_phone_unlock_reassigned();

select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure,
  $o$    when 'admin_do:lead_assign' then return app.lead_assign(p);$o$,
  $n$    when 'admin_do:lead_assign' then return app.lead_assign(p);
    when 'admin_do:lead_phone_unlock' then return app.lead_phone_unlock(p);
    when 'admin_do:lead_phone_hide' then return app.lead_phone_hide(p);$n$);
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure,
  $o$    when 'staff_do:lead_hold' then return app.lead_hold(p);$o$,
  $n$    when 'staff_do:lead_hold' then return app.lead_hold(p);
    when 'staff_do:lead_phone_ask' then return app.lead_phone_ask(p);$n$);

revoke all on function app.phone_unlocked_for(uuid, uuid), app.lead_phone_unlock(jsonb), app.lead_phone_hide(jsonb), app.lead_phone_ask(jsonb), app.lead_phone_unlock_reassigned() from public, anon, authenticated;
update app.schema_marker set version = 25, applied_at = now();
