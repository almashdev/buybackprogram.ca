-- BuyBack 0018: the release 2 allow-list of the staff door (same signature, same grants as 0013).
-- Who may do what: offers and seller messages are for Sales and Admin; labels, drop-offs, receiving, grading, IMEI
-- checks and returns are for Intake and Admin; payouts and ID reviews are for Finance and Admin. Every staff member
-- may read a sale (each role sees its own limited view) and add a note.
create or replace function app.door(p_staff uuid, p_aal text, p_call text, p_name text, p jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path = app, public, pg_temp as $$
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
  if (p_name like 'lead%' or p_name like 'price%' or p_name like 'offer%' or p_name in ('model_save', 'visitors_live', 'visitor_history', 'quotes_list', 'sale_walk_in', 'sale_message_send', 'sale_text_send', 'sales_dashboard')) and v_role not in ('admin', 'sales') then
    raise exception 'This is for Sales and administrators.' using errcode = '42501';
  end if;
  if (p_name like 'intake%' or p_name like 'imei%' or p_name like 'return%') and v_role not in ('admin', 'intake') then raise exception 'This is for Intake and administrators.' using errcode = '42501'; end if;
  if (p_name like 'label%' or p_name like 'dropoff%') and v_role not in ('admin', 'intake', 'sales') then raise exception 'This is for Intake, Sales and administrators.' using errcode = '42501'; end if;
  if (p_name like 'payout%' or p_name like 'identity%') and v_role not in ('admin', 'finance') then raise exception 'This is for Finance and administrators.' using errcode = '42501'; end if;
  perform set_config('app.staff_id', p_staff::text, true);
  perform set_config('app.staff_role', v_role, true);
  if v_write then insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, p_call, p_name, jsonb_build_object('keys', (select coalesce(jsonb_agg(k), '[]') from jsonb_object_keys(p) k), 'id', coalesce(p ->> 'id', p ->> 'device_id', p ->> 'sale_id'))); end if;

  case p_call || ':' || p_name
    when 'staff_read:whoami' then return jsonb_build_object('id', p_staff, 'role', v_role, 'owner', v_owner, 'name', (select name from app.staff where id = p_staff));
    when 'staff_read:today' then return app.today(p);
    when 'staff_read:leads_list' then return app.leads_list(p);
    when 'staff_read:lead_get' then return app.lead_get(p);
    when 'staff_read:lead_person' then return app.lead_person(p);
    when 'staff_read:quotes_list' then return app.quotes_list(p);
    when 'staff_read:prices_list' then return app.prices_list(p);
    when 'staff_read:todos_list' then return app.todos_list(p);
    when 'staff_read:alerts_list' then return app.alerts_list(p);
    when 'staff_read:activity_list' then return app.activity_list(p);
    when 'staff_read:visitors_live' then return app.visitors_live(p);
    when 'staff_read:visitor_history' then return app.visitor_history(p);
    when 'staff_read:call_scripts' then return app.call_scripts(p);
    when 'staff_read:sales_list' then return app.sales_list(p);
    when 'staff_read:sale_get' then return app.sale_get(p);
    when 'staff_read:sales_dashboard' then return app.sales_dashboard(p);
    when 'staff_read:intake_queue' then return app.intake_queue(p);
    when 'staff_read:payouts_list' then return app.payouts_list(p);
    when 'staff_read:identity_queue' then return app.identity_queue(p);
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
    when 'staff_do:offer_create' then return app.offer_create(p);
    when 'staff_do:offer_send' then return app.offer_send(p);
    when 'staff_do:offer_withdraw' then return app.offer_withdraw(p);
    when 'staff_do:offer_accept_staff' then return app.offer_accept_staff(p);
    when 'staff_do:sale_walk_in' then return app.sale_walk_in(p);
    when 'staff_do:sale_note_add' then return app.sale_note_add(p);
    when 'staff_do:sale_message_send' then return app.sale_message_send(p);
    when 'staff_do:sale_text_send' then return app.sale_text_send(p);
    when 'staff_do:label_set' then return app.label_set(p);
    when 'staff_do:dropoff_set' then return app.dropoff_set(p);
    when 'staff_do:intake_receive' then return app.intake_receive(p);
    when 'staff_do:intake_grade' then return app.intake_grade(p);
    when 'staff_do:intake_finish' then return app.intake_finish(p);
    when 'staff_do:imei_check_set' then return app.imei_check_set(p);
    when 'staff_do:return_ship' then return app.return_ship(p);
    when 'staff_do:identity_review' then return app.identity_review(p);
    when 'staff_do:payout_prepare' then return app.payout_prepare(p);
    when 'staff_do:payout_approve' then return app.payout_approve(p);
    when 'staff_do:payout_send' then return app.payout_send(p);
    when 'staff_do:payout_fail' then return app.payout_fail(p);
    when 'staff_do:payout_day_reconcile' then return app.payout_day_reconcile(p);
    when 'admin_read:settings_list' then return app.settings_list(p);
    when 'admin_read:legal_list' then return app.legal_list(p);
    when 'admin_read:health_view' then return app.health_view(p) || jsonb_build_object('data_health', app.data_health_list(p));
    when 'admin_read:seo_admin' then return app.seo_admin(p);
    when 'admin_read:staff_list' then return app.staff_list(p);
    when 'admin_read:seller_view' then return app.seller_view(p);
    when 'admin_do:setting_set' then return app.setting_set(p);
    when 'admin_do:legal_save' then return app.legal_save(p);
    when 'admin_do:legal_approve' then return app.legal_approve(p);
    when 'admin_do:lead_assign' then return app.lead_assign(p);
    when 'admin_do:leads_assign_bulk' then return app.leads_assign_bulk(p);
    when 'admin_do:sale_assign' then return app.sale_assign(p);
    when 'admin_do:todo_assign' then return app.todo_assign(p);
    when 'admin_do:model_save' then return app.model_save(p);
    when 'admin_do:carrier_days_set' then return app.carrier_days_set(p);
    when 'admin_do:redirect_save' then return app.redirect_save(p);
    when 'admin_do:payout_correct' then return app.payout_correct(p);
    when 'admin_do:data_health_run' then return app.data_health_run();
    else raise exception 'That action is not available.' using errcode = '42883';
  end case;
end $$;

-- Nothing new is callable from a browser role; the web role gets exactly the functions the server calls.
do $$
declare f record;
begin
  for f in select p.oid::regprocedure sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'app' loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
  end loop;
end $$;
grant execute on function app.sale_public(text), app.seller_sale(uuid, uuid), app.seller_act(text, uuid, uuid, text, jsonb), app.accept_now(text), app.seller_home(uuid), app.seller_profile_save(uuid, jsonb),
  app.seller_terms_accept(uuid), app.seller_delete(uuid), app.seller_link_request(text, text), app.seller_link_use(text, text), app.seller_link_peek(text, text), app.seller_auth(text), app.seller_password_set(uuid, text, boolean),
  app.seller_session_open(uuid, text, text), app.seller_session_get(text), app.seller_session_close(text), app.document_add(jsonb), app.document_open(uuid, uuid, uuid, text), app.documents_purge_take(integer), app.documents_purged(uuid[]),
  app.sales_tick(), app.digests_send(), app.data_health_run(), app.texts_due(integer), app.texts_result(jsonb), app.internal_orders(integer, timestamptz, text, jsonb), app.internal_money(date, date, boolean),
  app.sale_id_for(text, uuid, uuid), app.payout_methods(), app.agreement_copy(uuid) to service_role;
update app.schema_marker set version = 18, applied_at = now();
