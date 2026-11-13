-- BuyBack 0013: the release 1 allow-list of the staff door. Replaces the body made in 0002 (same signature, same grants).
-- Tiers: admin_* for Admin; ops_* for Admin, Intake and Finance; staff_* for every active staff member. Lead work is
-- for Sales and Admin. Nothing a client sends is ever run as SQL: a name not listed here is refused.
create or replace function app.door(p_staff uuid, p_aal text, p_call text, p_name text, p jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path = app, public as $$
declare
  v_role  text;
  v_owner boolean;
  v_write boolean := p_call like '%\_do';
  v_tier  text := split_part(p_call, '_', 1);
begin
  select role, owner into v_role, v_owner from app.staff where id = p_staff and active;
  if v_role is null then raise exception 'You do not have access.' using errcode = '42501'; end if;
  if p_aal is distinct from 'aal2' then raise exception 'Confirm your second step to continue.' using errcode = '42501'; end if;
  if v_owner then v_role := 'admin'; end if;
  if v_tier = 'admin' and v_role <> 'admin' then raise exception 'This is for administrators.' using errcode = '42501'; end if;
  if v_tier = 'ops' and v_role not in ('admin', 'intake', 'finance') then raise exception 'This is for operations staff.' using errcode = '42501'; end if;
  if (p_name like 'lead%' or p_name like 'price%' or p_name in ('model_save', 'visitors_live', 'visitor_history', 'quotes_list')) and v_role not in ('admin', 'sales') then
    raise exception 'This is for Sales and administrators.' using errcode = '42501';
  end if;
  perform set_config('app.staff_id', p_staff::text, true);
  perform set_config('app.staff_role', v_role, true);
  if v_write then insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, p_call, p_name, jsonb_build_object('keys', (select coalesce(jsonb_agg(k), '[]') from jsonb_object_keys(p) k), 'id', p ->> 'id')); end if;

  case p_call || ':' || p_name
    when 'staff_read:whoami' then return jsonb_build_object('id', p_staff, 'role', v_role, 'owner', v_owner, 'name', (select name from app.staff where id = p_staff));
    when 'staff_read:today' then return app.today(p);
    when 'staff_read:leads_list' then return app.leads_list(p);
    when 'staff_read:lead_get' then return app.lead_get(p);
    when 'staff_read:quotes_list' then return app.quotes_list(p);
    when 'staff_read:prices_list' then return app.prices_list(p);
    when 'staff_read:todos_list' then return app.todos_list(p);
    when 'staff_read:alerts_list' then return app.alerts_list(p);
    when 'staff_read:activity_list' then return app.activity_list(p);
    when 'staff_read:visitors_live' then return app.visitors_live(p);
    when 'staff_read:visitor_history' then return app.visitor_history(p);
    when 'staff_read:call_scripts' then return app.call_scripts(p);
    when 'staff_do:lead_claim' then return app.lead_claim(p);
    when 'staff_do:lead_release' then return app.lead_release(p);
    when 'staff_do:lead_note_add' then return app.lead_note_add(p);
    when 'staff_do:lead_set_status' then return app.lead_set_status(p);
    when 'staff_do:lead_hold' then return app.lead_hold(p);
    when 'staff_do:price_set' then return app.price_set(p);
    when 'staff_do:prices_import' then return app.prices_import(p);
    when 'staff_do:prices_reviewed' then return app.prices_reviewed(p);
    when 'staff_do:todo_add' then return app.todo_add(p);
    when 'staff_do:todo_close' then return app.todo_close(p);
    when 'staff_do:todo_snooze' then return app.todo_snooze(p);
    when 'staff_do:alerts_read' then return app.alerts_read(p);
    when 'staff_do:bug_report_add' then return app.bug_report_add(p);
    when 'admin_read:settings_list' then return app.settings_list(p);
    when 'admin_read:legal_list' then return app.legal_list(p);
    when 'admin_read:health_view' then return app.health_view(p);
    when 'admin_read:seo_admin' then return app.seo_admin(p);
    when 'admin_read:staff_list' then return app.staff_list(p);
    when 'admin_do:setting_set' then return app.setting_set(p);
    when 'admin_do:legal_save' then return app.legal_save(p);
    when 'admin_do:legal_approve' then return app.legal_approve(p);
    when 'admin_do:lead_assign' then return app.lead_assign(p);
    when 'admin_do:todo_assign' then return app.todo_assign(p);
    when 'admin_do:model_save' then return app.model_save(p);
    when 'admin_do:carrier_days_set' then return app.carrier_days_set(p);
    when 'admin_do:redirect_save' then return app.redirect_save(p);
    else raise exception 'That action is not available.' using errcode = '42883';
  end case;
end $$;
update app.schema_marker set version = 13, applied_at = now();
