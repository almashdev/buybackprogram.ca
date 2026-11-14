-- Put at the top of any migration that changes a function in place. Migrations are history (spec section 4): an applied
-- migration is never edited, so a change to a function is a new migration that wraps or patches it. patch_fn stops the
-- migration when the old text is not found, so a change another migration made to the same function is noticed instead
-- of overwritten.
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

-- A new function that must be callable by the same roles as the one it replaces.
create function pg_temp.copy_grants(p_new regprocedure, p_old regprocedure) returns void
language plpgsql as $$
declare g text;
begin
  execute format('revoke all on function %s from public, anon, authenticated', p_new);
  foreach g in array array['anon', 'authenticated', 'service_role'] loop
    if has_function_privilege(g, p_old, 'execute') then execute format('grant execute on function %s to %I', p_new, g); end if;
  end loop;
end $$;

-- 0021: what the reference platform's release 44 changed that applies to BuyBack (ported in shape from the reference platform's 2790:
-- Sales reads only their own leads, two restrictive policies; here the door's read models and the hub's list, since staff
-- reach the data only through the door). A Sales person sees the leads they hold and the open pool they may claim
-- (numbers masked, as before), never a lead another person holds; Admin sees all. Calls go out on the shared line in the
-- hub's browser phone (kit 0.1.4 requestHubCall), never the staff member's own number: lead_call_target reads the number
-- on the server for the person asking.

create function app.lead_visible(p_owner uuid, p_status text) returns boolean language sql stable set search_path = app, pg_temp as $$
  select app.role_now() is distinct from 'sales' or p_owner = app.staff_now() or (p_owner is null and p_status in ('new', 'contacted', 'qualified', 'quoted')) $$;

select pg_temp.patch_fn('app.leads_list(jsonb)'::regprocedure,
  $o$      order by l.created_at desc limit 200) l),$o$,
  $n$        and app.lead_visible(l.owner_id, l.status)
      order by l.created_at desc limit 200) l),$n$);
select pg_temp.patch_fn('app.leads_list(jsonb)'::regprocedure,
  $o$count(*) filter (where first_reply_at is null and status = 'new' and first_reply_due_at < now())) from app.lead))$o$,
  $n$count(*) filter (where first_reply_at is null and status = 'new' and first_reply_due_at < now())) from app.lead where app.lead_visible(owner_id, status)))$n$);
select pg_temp.patch_fn('app.lead_get(jsonb)'::regprocedure, $o$from app.lead l where l.id = (p ->> 'id')::uuid $o$, $n$from app.lead l where l.id = (p ->> 'id')::uuid and app.lead_visible(l.owner_id, l.status) $n$);
select pg_temp.patch_fn('app.lead_person(jsonb)'::regprocedure, $o$from app.lead l where l.id = (p ->> 'id')::uuid $o$, $n$from app.lead l where l.id = (p ->> 'id')::uuid and app.lead_visible(l.owner_id, l.status) $n$);
select pg_temp.patch_fn('app.lead_person(jsonb)'::regprocedure, $o$from app.lead o where o.id <> l.id and$o$, $n$from app.lead o where o.id <> l.id and app.lead_visible(o.owner_id, o.status) and$n$);
select pg_temp.patch_fn('app.lead_note_add(jsonb)'::regprocedure, $o$  if l.id is null then raise exception 'That lead was not found.'$o$, $n$  if l.id is null or not app.lead_visible(l.owner_id, l.status) then raise exception 'That lead was not found.'$n$);
select pg_temp.patch_fn('app.lead_set_status(jsonb)'::regprocedure, $o$closed_at = case when v in ('won', 'lost', 'spam') then now() else null end, updated_at = now() where id = (p ->> 'id')::uuid;$o$,
  $n$closed_at = case when v in ('won', 'lost', 'spam') then now() else null end, updated_at = now() where id = (p ->> 'id')::uuid and app.lead_visible(owner_id, status);$n$);
select pg_temp.patch_fn('app.lead_hold(jsonb)'::regprocedure, $o$where id = (p ->> 'id')::uuid and (hold_until is null$o$, $n$where id = (p ->> 'id')::uuid and app.lead_visible(owner_id, status) and (hold_until is null$n$);
-- the hub reads leads for the person looking: only_owner for a Sales actor
select pg_temp.patch_fn('app.internal_list(text, integer, timestamptz, text, jsonb)'::regprocedure, $o$from app.lead l where p_what = 'leads' and l.status <> 'spam'$o$,
  $n$from app.lead l where p_what = 'leads' and l.status <> 'spam'
        and (nullif(p ->> 'only_owner', '') is null or l.owner_id = (p ->> 'only_owner')::uuid or (l.owner_id is null and l.status in ('new', 'contacted', 'qualified', 'quoted')))$n$);

-- A Call: the number of a lead the person holds (Admin: any), read on the server; the browser never sends one.
create function app.lead_call_target(p jsonb) returns jsonb language plpgsql stable security definer set search_path = app, pg_temp as $$
declare l app.lead;
begin
  select * into l from app.lead where id = (p ->> 'id')::uuid;
  if l.id is null or not app.lead_visible(l.owner_id, l.status) then raise exception 'That lead was not found.' using errcode = 'P0001'; end if;
  if app.role_now() <> 'admin' and l.owner_id is distinct from app.staff_now() then raise exception 'Claim the lead to call the seller.' using errcode = 'P0001'; end if;
  if l.phone is null then raise exception 'There is no phone number to call.' using errcode = 'P0001'; end if;
  return jsonb_build_object('phone', l.phone, 'name', l.name, 'about', jsonb_build_object('kind', 'lead', 'id', l.id));
end $$;
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $o$    when 'staff_read:lead_person' then return app.lead_person(p);$o$,
  $n$    when 'staff_read:lead_person' then return app.lead_person(p);
    when 'staff_read:lead_call_target' then return app.lead_call_target(p);$n$);

revoke all on function app.lead_visible(uuid, text), app.lead_call_target(jsonb) from public, anon, authenticated;
update app.schema_marker set version = 21, applied_at = now();
