-- 0061 the hub's admin bridge (kit internal/bridge.ts and sql/hub-bridge.sql.tmpl): approvals, the door catalogue and
-- door calls for the Almash hub, as the signed-in staff member through this business's own door and role rules.
-- BuyBack Program feeds: seller reviews and SEO intro drafts (decided in the hub); guide rewrites, photo touch-ups and marketing photos (need the page or the picture), ID checks and seller payouts (listed; decided here).


create table app.hub_door_allow (
  call  text not null check (call in ('staff_read', 'staff_do', 'ops_read', 'ops_do', 'admin_read', 'admin_do')),
  name  text not null check (name ~ '^[a-z][a-z0-9_]{1,59}$'),
  area  text not null check (area ~ '^[a-z][a-z_]{1,30}$'),
  label text not null check (length(label) between 2 and 80),
  path  text check (path ~ '^/[a-z0-9/_-]*$'),
  primary key (call, name)
);
alter table app.hub_door_allow enable row level security;
revoke all on app.hub_door_allow from public, anon, authenticated;

-- one door call for the hub: on the list, as the staff member, second step passed at the hub (the actor token is only
-- issued to a session with it)
create function app._hub_door(p_staff uuid, p_call text, p_name text, p jsonb) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  if not exists (select 1 from app.hub_door_allow a where a.call = p_call and a.name = p_name) then
    raise exception 'The hub cannot do that here. Open it in this business''s portal.' using errcode = '42883';
  end if;
  return coalesce(app.door(p_staff, 'aal2', p_call, p_name, (coalesce(p, '{}'::jsonb) - '_via') || jsonb_build_object('_via', 'hub')), 'null'::jsonb);
end $$;

create function app.hub_door(p_staff uuid, p_call text, p_name text, p jsonb, p_request text default null) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v jsonb; v_audit bigint;
begin
  v := app._hub_door(p_staff, p_call, p_name, p);
  if p_call like '%\_do' then
    insert into app.audit_log (actor, action, subject, detail)
    values (p_staff::text, 'hub_door', p_name, jsonb_build_object('via', 'hub', 'call', p_call, 'request_id', left(p_request, 80), 'target', left(p ->> 'id', 80)))
    returning id into v_audit;
  end if;
  return jsonb_build_object('result', v, 'audit_id', v_audit);
end $$;

create function app.hub_catalog() returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('call', a.call, 'name', a.name, 'area', a.area, 'label', a.label, 'path', a.path) order by a.area, a.label), '[]'::jsonb)
    from app.hub_door_allow a $$;

-- The audit row of a decision made from the hub, and its id for the hub's own audit row.
create function app._hub_decided(p_staff uuid, p_id text, p_approve boolean, p_reason text, p_request text) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v bigint;
begin
  insert into app.audit_log (actor, action, subject, detail)
  values (p_staff::text, case when p_approve then 'hub_approve' else 'hub_decline' end, left(p_id, 90),
          jsonb_build_object('via', 'hub', 'request_id', left(p_request, 80), 'reason', left(p_reason, 500)))
  returning id into v;
  return jsonb_build_object('ok', true, 'audit_id', v::text);
end $$;

-- An approval that moves money: listed in the hub, decided in the portal.
create function app._hub_money() returns void language plpgsql set search_path = pg_catalog, pg_temp as $$
begin
  raise exception 'This moves money, so it is decided in this business''s portal.' using errcode = 'P0001';
end $$;

insert into app.hub_door_allow (call, name, area, label, path) values
  ('admin_do', 'seo_draft_decide', 'content', 'Seo draft decide', '/admin/seo'),
  ('admin_read', 'ai_usage', 'running', 'Ai usage', '/admin'),
  ('admin_read', 'campaigns_list', 'running', 'Campaigns list', '/admin'),
  ('admin_read', 'crm_status', 'running', 'Crm status', '/admin'),
  ('admin_read', 'fr_intros_list', 'content', 'Fr intros list', '/admin'),
  ('admin_read', 'games_admin', 'running', 'Games admin', '/admin'),
  ('admin_read', 'guide_rewrite_get', 'content', 'Guide rewrite get', '/staff/guide'),
  ('admin_read', 'guides_admin', 'content', 'Guides admin', '/admin/guides'),
  ('admin_read', 'health_view', 'running', 'Health view', '/admin/health'),
  ('admin_read', 'kpi_board', 'running', 'Kpi board', '/admin/kpis'),
  ('admin_read', 'legal_list', 'running', 'Legal list', '/admin'),
  ('admin_read', 'marketing_view', 'content', 'Marketing view', '/admin/marketing'),
  ('admin_read', 'partners_list', 'customers', 'Partners list', '/admin'),
  ('admin_read', 'seller_view', 'customers', 'Seller view', '/admin'),
  ('admin_read', 'seo_admin', 'content', 'Seo admin', '/admin/seo'),
  ('admin_read', 'seo_drafts_list', 'content', 'Seo drafts list', '/admin/seo'),
  ('admin_read', 'settings_list', 'running', 'Settings list', '/admin/settings'),
  ('admin_read', 'social_list', 'content', 'Social list', '/admin'),
  ('admin_read', 'staff_access', 'people', 'Staff access', '/admin/staff-access'),
  ('admin_read', 'staff_list', 'people', 'Staff list', '/admin'),
  ('admin_read', 'usage_banner', 'running', 'Usage banner', '/admin/usage'),
  ('admin_read', 'usage_view', 'running', 'Usage view', '/admin/usage'),
  ('staff_do', 'review_decide', 'content', 'Review decide', '/staff/reviews'),
  ('staff_read', 'accounting', 'money', 'Accounting', '/staff/accounting'),
  ('staff_read', 'activity_list', 'running', 'Activity list', '/staff/activity'),
  ('staff_read', 'alerts_list', 'running', 'Alerts list', '/staff/alerts'),
  ('staff_read', 'api_keys_list', 'running', 'Api keys list', '/admin/api'),
  ('staff_read', 'bonus_codes_list', 'running', 'Bonus codes list', '/staff'),
  ('staff_read', 'bulk_get', 'running', 'Bulk get', '/staff'),
  ('staff_read', 'business_list', 'running', 'Business list', '/staff/business'),
  ('staff_read', 'call_scripts', 'running', 'Call scripts', '/staff'),
  ('staff_read', 'chat_get', 'inbox', 'Chat get', '/staff/chats'),
  ('staff_read', 'chats_list', 'inbox', 'Chats list', '/staff/chats'),
  ('staff_read', 'commissions_view', 'money', 'Commissions view', '/staff/commissions'),
  ('staff_read', 'deduction_evidence', 'money', 'Deduction evidence', '/staff'),
  ('staff_read', 'dispute_pack', 'money', 'Dispute pack', '/staff/disputes'),
  ('staff_read', 'disputes', 'money', 'Disputes', '/staff/disputes'),
  ('staff_read', 'finance_model', 'money', 'Finance model', '/staff'),
  ('staff_read', 'greeting', 'running', 'Greeting', '/staff'),
  ('staff_read', 'identity_queue', 'approvals', 'Identity queue', '/staff/identity'),
  ('staff_read', 'intake_queue', 'work', 'Intake queue', '/staff/intake'),
  ('staff_read', 'intake_test_get', 'work', 'Intake test get', '/staff/intake'),
  ('staff_read', 'lead_call_target', 'leads', 'Lead call target', '/staff/leads'),
  ('staff_read', 'lead_extras', 'leads', 'Lead extras', '/staff/leads'),
  ('staff_read', 'lead_get', 'leads', 'Lead get', '/staff/leads'),
  ('staff_read', 'lead_person', 'leads', 'Lead person', '/staff/leads'),
  ('staff_read', 'leads_list', 'leads', 'Leads list', '/staff/leads'),
  ('staff_read', 'live_map', 'visitors', 'Live map', '/staff/live-map'),
  ('staff_read', 'money_view', 'money', 'Money view', '/staff/money'),
  ('staff_read', 'my_tips', 'money', 'My tips', '/staff'),
  ('staff_read', 'payouts_list', 'money', 'Payouts list', '/staff/payouts'),
  ('staff_read', 'photo_edits_list', 'visitors', 'Photo edits list', '/staff'),
  ('staff_read', 'prices_list', 'running', 'Prices list', '/staff/prices'),
  ('staff_read', 'push_lost', 'running', 'Push lost', '/staff'),
  ('staff_read', 'quotes_list', 'work', 'Quotes list', '/staff/quotes'),
  ('staff_read', 'resale_list', 'work', 'Resale list', '/staff'),
  ('staff_read', 'reviews_list', 'content', 'Reviews list', '/staff/reviews'),
  ('staff_read', 'risk_list', 'running', 'Risk list', '/staff/risk'),
  ('staff_read', 'sale_get', 'work', 'Sale get', '/staff/sales'),
  ('staff_read', 'sales_dashboard', 'work', 'Sales dashboard', '/staff/sales'),
  ('staff_read', 'sales_list', 'work', 'Sales list', '/staff/sales'),
  ('staff_read', 'scorecard', 'people', 'Scorecard', '/staff/scorecard'),
  ('staff_read', 'stuck_settings', 'running', 'Stuck settings', '/staff'),
  ('staff_read', 'tips_report', 'money', 'Tips report', '/staff'),
  ('staff_read', 'today', 'running', 'Today', '/staff'),
  ('staff_read', 'todos_list', 'running', 'Todos list', '/staff/todos'),
  ('staff_read', 'vision_for_sale', 'work', 'Vision for sale', '/staff'),
  ('staff_read', 'visitor_history', 'visitors', 'Visitor history', '/staff/visitors'),
  ('staff_read', 'visitors_live', 'visitors', 'Visitors live', '/staff/visitors'),
  ('staff_read', 'work_chats', 'inbox', 'Work chats', '/staff');

-- Everything waiting for an Admin decision, newest first, in the bridge shape (at most 200).
create function app.internal_approvals() returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select coalesce(jsonb_agg(x order by x ->> 'raised_at' desc), '[]'::jsonb) from (
    select jsonb_build_object('id', 'review:' || r.id, 'kind', 'review', 'title', r.rating || ' star review on ' || s.code, 'detail', left(r.body, 280),
             'amount_cents', null, 'currency', null, 'money', false, 'decide', 'hub', 'role', 'admin', 'requested_by', 'Seller',
             'url', '/staff/reviews', 'raised_at', r.created_at, 'due_at', null)
      from app.review r join app.sale s on s.id = r.sale_id where r.status = 'pending'
    union all
    select jsonb_build_object('id', 'content:' || d.id, 'kind', 'content', 'title', 'SEO opening for ' || replace(d.target, '-', ' '), 'detail', left(d.body, 280),
             'amount_cents', null, 'currency', null, 'money', false, 'decide', 'hub', 'role', 'admin', 'requested_by', 'Writer',
             'url', '/admin/seo', 'raised_at', d.created_at, 'due_at', null)
      from app.seo_draft d where d.status = 'written'
    union all
    select jsonb_build_object('id', 'other:' || g.id, 'kind', 'other', 'title', 'Guide rewrite to check', 'detail', 'Open it to compare the new text with the page.',
             'amount_cents', null, 'currency', null, 'money', false, 'decide', 'portal', 'role', 'admin', 'requested_by', 'Writer',
             'url', '/admin/guides', 'raised_at', g.created_at, 'due_at', null)
      from app.guide_rewrite g where g.status = 'written'
    union all
    select jsonb_build_object('id', 'other:' || m.id, 'kind', 'other', 'title', 'Marketing photo to check', 'detail', 'Open it to see the picture.',
             'amount_cents', null, 'currency', null, 'money', false, 'decide', 'portal', 'role', 'admin', 'requested_by', 'Photo studio',
             'url', '/admin/marketing', 'raised_at', m.created_at, 'due_at', null)
      from app.marketing_photo m where m.status = 'done'
    union all
    select jsonb_build_object('id', 'other:' || e.id, 'kind', 'other', 'title', 'Photo touch-up to check', 'detail', 'Open it to see the picture.',
             'amount_cents', null, 'currency', null, 'money', false, 'decide', 'portal', 'role', 'intake', 'requested_by', 'Photo studio',
             'url', '/staff/shop', 'raised_at', e.created_at, 'due_at', null)
      from app.photo_edit e where e.status = 'done'
    union all
    select jsonb_build_object('id', 'id_check:' || i.id, 'kind', 'id_check', 'title', 'ID check for a seller', 'detail', 'Open it to see the document.',
             'amount_cents', null, 'currency', null, 'money', false, 'decide', 'portal', 'role', 'admin', 'requested_by', 'Seller',
             'url', '/staff/identity', 'raised_at', i.created_at, 'due_at', null)
      from app.identity_check i where i.status = 'pending'
    union all
    select jsonb_build_object('id', 'payout:' || p.id, 'kind', 'payout', 'title', 'Seller payout for ' || s.code, 'detail', null,
             'amount_cents', p.amount_cents, 'currency', 'CAD', 'money', true, 'decide', 'portal', 'role', 'finance', 'requested_by', 'Seller',
             'url', '/staff/payouts', 'raised_at', p.created_at, 'due_at', null)
      from app.payout p join app.sale s on s.id = p.sale_id where p.status = 'ready'
    limit 200) q(x) $$;

create function app.internal_approval_decide(p_staff uuid, p_id text, p_approve boolean, p_reason text, p_request text default null) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v_kind text := split_part(p_id, ':', 1); v_ref uuid;
begin
  if not p_approve and length(btrim(coalesce(p_reason, ''))) < 3 then raise exception 'Say why it is declined.' using errcode = 'P0001'; end if;
  begin v_ref := split_part(p_id, ':', 2)::uuid; exception when others then raise exception 'That item was not found.' using errcode = 'P0001'; end;
  case v_kind
    when 'review' then
      perform app._hub_door(p_staff, 'staff_do', 'review_decide', jsonb_build_object('id', v_ref, 'publish', p_approve, 'reason', p_reason));
    when 'content' then
      perform app._hub_door(p_staff, 'admin_do', 'seo_draft_decide', jsonb_build_object('id', v_ref, 'approve', p_approve));
    when 'other' then raise exception 'Open it in BuyBack Program to see the page or the picture.' using errcode = 'P0001';
    when 'id_check' then raise exception 'Open the ID check in BuyBack Program to see the document.' using errcode = 'P0001';
    when 'payout' then perform app._hub_money();
    else raise exception 'That item was not found.' using errcode = 'P0001';
  end case;
  return app._hub_decided(p_staff, p_id, p_approve, p_reason, p_request);
end $$;

do $$
declare f text;
begin
  foreach f in array array['app._hub_door(uuid, text, text, jsonb)', 'app._hub_decided(uuid, text, boolean, text, text)', 'app._hub_money()'] loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
  end loop;
  foreach f in array array['app.hub_door(uuid, text, text, jsonb, text)', 'app.hub_catalog()', 'app.internal_approvals()', 'app.internal_approval_decide(uuid, text, boolean, text, text)'] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;

update app.schema_marker set version = 61, applied_at = now();
